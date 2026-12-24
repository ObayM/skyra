import { Mathly, troubleOf, type Craft, type Pending, type Problem, type Vault as MathlyVault } from "../../../helper/src/mathly.ts"
import { courseLessons } from "../../../app/lesson.mjs"
import type { Store } from "../data/store"
import type { Vault } from "./key"

export type Course = { id: string; name: string; subject: string; units: number; lessons: number }
export type Entry = { phase: "out" | "waiting" | "in"; problem?: Problem }
export type Library = ReturnType<typeof openLibrary>
type Options = { store: Store; vault: Vault; craft: Craft; origin: string; browse: (url: string) => void }

const back = "skyra://mathly"

const kept = (vault: Vault): MathlyVault => ({ read: () => vault.read("mathly"), write: text => vault.write("mathly", text), clear: () => vault.write("mathly", "") })

export function openLibrary({ store, vault, craft, origin, browse }: Options) {
  const listeners = new Set<() => void>()
  const mathly = new Mathly(origin, kept(vault), craft)
  let entry: Entry = { phase: mathly.signedIn() ? "in" : "out" }

  function move(next: Entry) {
    entry = next
    listeners.forEach(tell => tell())
  }

  const settle = (error?: unknown) => move(mathly.signedIn() ? { phase: "in" } : { phase: "out", ...(error ? { problem: troubleOf(error) } : {}) })

  async function signIn() {
    move({ phase: "waiting" })
    try {
      const pending = await mathly.begin(back)
      vault.write("mathlyAsked", JSON.stringify(pending))
      browse(pending.url)
    } catch (error) {
      settle(error)
    }
  }

  async function cameBack(url: string) {
    const asked = vault.read("mathlyAsked")
    if (!asked || !url.startsWith(back)) return
    vault.write("mathlyAsked", "")
    await mathly.finish(JSON.parse(asked) as Pending, new URLSearchParams(url.split("?")[1])).then(() => settle(), settle)
  }

  async function reached<Answer>(ask: Promise<Answer>) {
    try {
      return await ask
    } finally {
      if (entry.phase === "in" && !mathly.signedIn()) settle()
    }
  }

  async function fill(subject: string, course: string) {
    const lessons = courseLessons(await reached(mathly.catalog(course)))
    store.changeSubject(subject, { lessons })
  }

  return {
    mathly,
    entry: () => entry,
    signIn,
    cameBack,
    signOut() {
      mathly.signOut()
      settle()
    },
    courses: async () => ((await reached(mathly.catalog())).courses ?? []) as Course[],
    async add({ id, name, subject }: Course) {
      const known = store.subjects().find(({ mathly }) => (mathly as { course?: string } | undefined)?.course === id)
      const added = known?.id ?? store.addSubject({ name, mathly: { course: id, title: name, subject } })
      if (!known?.lessons) await fill(added, id)
      return added
    },
    fill,
    onChange(listener: () => void) {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    },
  }
}
