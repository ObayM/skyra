import type { Shelf } from "../../../helper/src/book.ts"
import type { Mathly } from "../../../helper/src/mathly.ts"
import type { AgentEvent, HostMessage } from "../../../helper/src/wire.ts"
import { dayOf } from "../../../app/reviews.mjs"
import type { Subject } from "../data/records"
import type { Store } from "../data/store"
import type { Outgoing, Spare } from "./shape"

export type Address = { preset: string; baseUrl: string; key: string }
export type Key = Address & { model: string; name: string }
export type Model = { id: string; name: string }
export type Found = { models: Model[]; problem?: string }
export type Spent = { month: string; tokens: number; cost: number | null }
type Kept = "key" | "spent" | "mathly" | "mathlyAsked"
export type Vault = { read(name: Kept): string | null; write(name: Kept, value: string | null): void }
export type KeyRing = ReturnType<typeof openKeyRing>

type Tell = (chat: string, event: AgentEvent) => void
type Usage = { input: number; output: number; cost: number | null }
type Pocket = { knows(chat: string): boolean; post(message: Outgoing): void; forget(): void }
type Setup = {
  config: () => Key | null
  tell: Tell
  spent: (usage: Usage) => void
  subject: (id: string) => { name?: string; field?: string } | null
  shelf: (subject: string) => Shelf | null
  mathly: Mathly
  notes: { read(subject: string): string; write(subject: string, notes: string): null }
}
export type Teacher = { openPocket(setup: Setup): Pocket; apiStatus(address: Address): Promise<Found> }
type Options = { store: Store; vault: Vault; shelf: Setup["shelf"]; mathly: Mathly; load: () => Teacher }

export function openKeyRing({ store, vault, shelf, mathly, load }: Options) {
  const listeners = new Set<() => void>()
  let key: Key | null = JSON.parse(vault.read("key") ?? "null")
  let pocket: Pocket | null = null

  function save(next: Key | null) {
    key = next
    vault.write("key", next && JSON.stringify(next))
    pocket?.forget()
    listeners.forEach(tell => tell())
  }

  function spentSoFar(): Spent {
    const month = (dayOf(new Date()) as string).slice(0, 7)
    const saved: Spent | null = JSON.parse(vault.read("spent") ?? "null")
    return saved?.month === month ? saved : { month, tokens: 0, cost: null }
  }

  function count({ input, output, cost }: Usage) {
    const { month, tokens, cost: before } = spentSoFar()
    vault.write("spent", JSON.stringify({ month, tokens: tokens + input + output, cost: cost === null ? before : (before ?? 0) + cost }))
    listeners.forEach(tell => tell())
  }

  async function models(address: Address): Promise<Found> {
    const { models, problem } = await load().apiStatus(address)
    return { models, problem: problem ?? (models.length ? undefined : "unknown") }
  }

  async function receive({ preset, baseUrl, key: secret }: Extract<HostMessage, { type: "key" }>) {
    const kept = key?.baseUrl === baseUrl ? key : null
    save({ preset, baseUrl, key: secret, model: kept?.model ?? "", name: kept?.name ?? "" })
    if (kept?.model) return
    const wanted = store.allChats().find(chat => chat.provider === "api" && chat.model)?.model as string | undefined
    const known = wanted && (await models(key!)).models.find(({ id }) => id === wanted)
    if (known && key && !key.model) save({ ...key, model: known.id, name: known.name })
  }

  function spare(tell: Tell): Spare {
    const teacher = () =>
      (pocket ??= load().openPocket({
        config: () => key,
        tell,
        spent: count,
        subject: id => (store.subjects().find(subject => subject.id === id) as (Subject & { field?: string }) | undefined) ?? null,
        shelf,
        mathly,
        notes: { read: store.notes, write: (subject, notes) => (store.keepNotes(subject, notes), null) },
      }))
    return {
      ready: () => !!key?.model,
      name: () => key?.name ?? "",
      knows: chat => !!pocket?.knows(chat),
      post(message) {
        teacher().post(message)
        return true
      },
    }
  }

  return {
    current: () => key,
    spent: spentSoFar,
    save,
    models,
    receive,
    spare,
    onChange(listener: () => void) {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    },
  }
}
