import { expect } from "bun:test"
import { createHash } from "node:crypto"
import { replayed } from "../../../app/reviews.mjs"
import { startServer } from "../../../server/test/devices.ts"
import { openStore } from "../../src/data/store"
import type { Store } from "../../src/data/store"
import { openSync } from "../../src/data/sync"
import type { Clock, Files } from "../../src/data/sync"
import type { Database } from "../../src/data/database"
import { bunDatabase } from "./bun"
import { openDesktop } from "./desktop"

export const hour = 3_600_000
export const day = 24 * hour

export function fakeClock(at = Date.parse("2026-12-24T09:00:00Z")) {
  let timers: { due: number; run: () => void }[] = []
  return {
    at,
    now() {
      return this.at
    },
    after(ms: number, run: () => void) {
      const timer = { due: this.at + ms, run }
      timers.push(timer)
      return () => void (timers = timers.filter(other => other !== timer))
    },
    waits() {
      return timers.map(timer => timer.due - this.at)
    },
    pass(ms: number) {
      this.at += ms
      const due = timers.filter(timer => timer.due <= this.at)
      timers = timers.filter(timer => timer.due > this.at)
      for (const timer of due) timer.run()
    },
  }
}

export function memoryFiles() {
  const saved = new Map<string, Uint8Array>()
  const files: Files = {
    sha256: async bytes => createHash("sha256").update(bytes).digest("hex"),
    async save(name, bytes) {
      saved.set(name, bytes)
      return `file:///pictures/${name}`
    },
    read: async url => saved.get(url.slice("file:///pictures/".length))!,
  }
  return { ...files, saved }
}

type PhoneOptions = { db?: Database; clock?: Clock; fetch?: typeof fetch; token?: string; files?: Files }

export async function openAccount(email = "a@b.co", started = startServer()) {
  const { server, call, url, signIn, clock: serverClock } = started
  const clock = fakeClock()
  const device = async (name: string) => {
    serverClock.at += 2 * hour
    return signIn(email, name)
  }
  const { token } = await device("laptop")
  const post = async (body: object) => (await call("POST", "/v1/sync", body, token)).body

  return {
    ...started,
    clock,
    token,
    post,
    device,
    stop: () => server.stop(true),
    desktop: (offset = 0) => openDesktop(post, () => clock.now() + offset),
    async phone({ db = bunDatabase(), clock: own = clock, fetch: through = fetch, token: known, files = memoryFiles() }: PhoneOptions = {}) {
      const signedIn = known ?? (await device("phone")).token
      const store = openStore(db, () => own.now())
      const sync = openSync({ store, server: url(""), token: signedIn, email, files, fetch: through, clock: own })
      return { db, store, sync, token: signedIn }
    },
  }
}

const byId = (a: { id: string }, b: { id: string }) => (a.id < b.id ? -1 : 1)

export function reviewsOf(from: { cards(): any[]; answers(): any[] }) {
  return JSON.parse(JSON.stringify({ cards: [...from.cards()].sort(byId), answers: [...from.answers()].sort(byId) }))
}

export function expectHonest(store: Store) {
  for (const card of store.cards()) expect(card).toEqual(replayed({ ...card }, store.answers()))
}

export const start = { last: "2026-12-20", due: "2026-12-24", stability: 2.3, difficulty: 2.1, reps: 0, lapses: 0 }
export const card = (id: string, at: number, front = `Question ${id}`) => ({ kind: "card", id, at, data: { id, subject: "s1", chat: "c1", concept: "Limits", front, back: "Back", created: "2026-12-20T08:00:00.000Z", start } })
export const review = (id: string, of: string, at: number, grade = 3) => ({ kind: "review", id, at, data: { id, card: of, at: new Date(at).toISOString(), day: new Date(at).toISOString().slice(0, 10), grade, days: 4 } })
