import { Database as Sqlite } from "bun:sqlite"
import { afterEach, expect, test } from "bun:test"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { openStore } from "../../src/data/store"
import { card, day, expectHonest, review, reviewsOf } from "./account"
import { bunDatabase } from "./bun"

const cleanups: (() => void)[] = []
afterEach(() => cleanups.splice(0).forEach(clean => clean()))

const time = Date.parse("2026-12-24T09:00:00Z")
const pull = (store: ReturnType<typeof openStore>, changes: object[]) => store.remote.receive([], { changes, cursor: 1, more: false })
const message = (id: string, chat: string, pos: number) => ({ kind: "message", id, at: time, data: { chat, message: { pos, role: "teacher", text: id } } })
const chat = (id: string, updated: string, more = {}) => ({ kind: "chat", id, at: time, data: { id, title: id, updated, ...more } })

test("only the first answer of a day moves a card, and an undo puts it back", () => {
  let now = time
  const store = openStore(bunDatabase(), () => now++)
  pull(store, [card("k1", time)])
  const before = store.card("k1")
  expect(before).toMatchObject({ due: "2026-12-24", reps: 0, reviewed: "" })
  const missed = store.grade("k1", 1, 1)
  const after = store.card("k1")
  expect(after).toMatchObject({ due: "2026-12-25", reps: 1, lapses: 1, reviewed: "2026-12-24" })
  store.grade("k1", 3, 1, true)
  expect(store.card("k1")).toEqual(after)
  expect(store.answers().map(answer => answer.repeat)).toEqual([undefined, true])
  store.ungrade(missed)
  expect(store.card("k1")).toEqual(before)
})

test("cards can be added, changed, removed and restored, and never sync their schedule", () => {
  const db = bunDatabase()
  const store = openStore(db, () => time)
  pull(store, [])
  const id = store.add({ front: "Q", back: "A", subject: "s1" })
  store.change(id, { front: "Better", skipped: "2026-12-24" })
  store.change("nobody", { front: "Better" })
  expect(store.card(id)).toMatchObject({ front: "Better", back: "A", skipped: "2026-12-24", reps: 0 })
  const removed = store.remove(id)!
  expect(store.card(id)).toBeNull()
  expect(store.remove(id)).toBeNull()
  store.restore(removed)
  const [sent] = store.remote.outgoing()
  expect(Object.keys(sent.data as object).sort()).toEqual(["back", "created", "front", "id", "skipped", "start", "subject"])
  expect(sent.at).toBe(time + 3)
})

test("lists stay the same object until something in them changes, and watchers hear what did", () => {
  const store = openStore(bunDatabase(), () => time)
  pull(store, [card("k1", time), card("k2", time), { kind: "subject", id: "s1", at: time, data: { id: "s1", name: "Maths", field: "maths" } }])
  const heard: [string, string[]][] = []
  for (const topic of ["card", "review", "subject", "chat"] as const) store.watch(topic, ids => heard.push([topic, ids]))
  const cards = store.cards()
  const subjects = store.subjects()
  const untouched = store.card("k2")
  expect(store.cards()).toBe(cards)
  const answer = store.grade("k1", 3, 4)
  expect(heard.sort()).toEqual([["card", ["k1"]], ["review", [answer]]])
  expect(store.cards()).not.toBe(cards)
  expect(store.card("k2")).toBe(untouched)
  expect(store.subjects()).toBe(subjects)
  expect(subjects).toEqual([{ id: "s1", name: "Maths", field: "maths" }])
  heard.length = 0
  pull(store, [card("k1", time), message("m1", "c1", 1)])
  expect(heard).toEqual([["chat", ["c1"]]])
})

test("chats come newest first without archived or empty ones, and messages in order", () => {
  const store = openStore(bunDatabase(), () => time)
  pull(store, [message("m2", "old", 20), message("m1", "old", 10.5), message("m3", "new", 1), message("m4", "away", 1)])
  expect(store.chats()).toEqual([])
  pull(store, [chat("old", "2026-12-01"), chat("new", "2026-12-20"), chat("away", "2026-12-21", { archived: true }), chat("empty", "2026-12-22")])
  expect(store.chats().map(known => known.id)).toEqual(["new", "old"])
  expect(store.chat("old").map(known => known.id)).toEqual(["m1", "m2"])
  expect(store.chat("nobody")).toEqual([])
  pull(store, [{ kind: "message", id: "m3", at: time + 1, deleted: true }, { kind: "chat", id: "old", at: time + 1, deleted: true }])
  expect(store.chats().map(known => known.id)).toEqual(["old"])
})

test("settings read as text, empty when missing", () => {
  const store = openStore(bunDatabase(), () => time)
  pull(store, [{ kind: "setting", id: "dailyReviews", at: time, data: { value: "30" } }])
  expect(store.setting("dailyReviews")).toBe("30")
  expect(store.setting("language")).toBe("")
  store.set("dailyReviews", "50")
  expect(store.setting("dailyReviews")).toBe("50")
  expect(store.remote.outgoing()).toMatchObject([{ kind: "setting", id: "dailyReviews", deleted: false, data: { value: "50" } }])
})

test("schedules saved by other rules are worked out again", () => {
  const db = bunDatabase()
  const store = openStore(db, () => time)
  pull(store, [card("k1", time), review("r1", "k1", time)])
  const honest = store.cards()
  db.run("update schedules set data = json_set(data, '$.due', '2030-01-01')")
  expect(openStore(db).card("k1")?.due).toBe("2030-01-01")
  db.run("update state set value = 'older' where key = 'rules'")
  expect(openStore(db).cards()).toEqual(honest)
})

test("2,000 cards and 20,000 answers open quickly", () => {
  const folder = mkdtempSync(join(tmpdir(), "skyra-store-"))
  cleanups.push(() => rmSync(folder, { recursive: true }))
  const open = () => openStore(bunDatabase(new Sqlite(join(folder, "db"))), () => time)
  const timings: Record<string, number> = {}
  const timed = <Result>(name: string, work: () => Result) => {
    const from = performance.now()
    const result = work()
    timings[name] = Math.round((performance.now() - from) * 10) / 10
    return result
  }
  const cards = Array.from({ length: 2000 }, (_, n) => card(`k${n}`, time))
  const answers = Array.from({ length: 20_000 }, (_, n) => review(`r${n}`, `k${n % 2000}`, time - 400 * day + Math.floor(n / 2000) * 30 * day + n, 1 + (n % 4)))
  const all = [...cards, ...answers]
  const first = open()
  timed("pull 44 pages", () => {
    for (let at = 0; at < all.length; at += 500) pull(first, all.slice(at, at + 500))
  })
  timed("work out every schedule", () => first.cards())
  const store = timed("open", () => {
    const opened = open()
    opened.cards()
    return opened
  })
  timed("all answers", () => store.answers())
  timed("grade and read back", () => {
    store.grade("k7", 3, 4)
    store.cards()
    store.answers()
  })
  console.log(timings)
  expect(store.cards()).toHaveLength(2000)
  expect(store.answers()).toHaveLength(20_001)
  expect(timings.open).toBeLessThan(200)
  expect(reviewsOf({ cards: () => store.cards().slice(0, 7), answers: () => [] })).toEqual(reviewsOf({ cards: () => first.cards().slice(0, 7), answers: () => [] }))
  expectHonest({ ...store, cards: () => store.cards().slice(0, 50) })
})
