import { afterEach, expect, test } from "bun:test"
import { serve } from "../main.ts"

const running: { stop: () => void }[] = []
afterEach(() => running.splice(0).forEach(server => server.stop()))

async function start() {
  const { server } = serve({ db: ":memory:", secret: "test", port: 0, mail: async () => {}, newCode: () => "123456" })
  running.push(server)
  const call = async (path: string, body: object, token?: string) => {
    const response = await fetch(`http://localhost:${server.port}${path}`, {
      method: "POST",
      headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(body),
    })
    return { status: response.status, body: await response.json() }
  }
  const computer = async (email: string) => {
    await call("/v1/code", { email })
    const { token } = (await call("/v1/verify", { email, code: "123456" })).body
    return (since: number, changes: object[] = []) => call("/v1/sync", { since, changes }, token)
  }
  return { call, computer }
}

const star = (id: string, at: number, skill = id) => ({ kind: "star", id, at, data: { skill } })

test("what one computer sends reaches the other, and only once", async () => {
  const { computer } = await start()
  const laptop = await computer("a@b.co")
  const desktop = await computer("a@b.co")
  const sent = await laptop(0, [star("s1", 10), { kind: "message", id: "m1", at: 10, data: { chat: "c1", text: "hi" } }])
  expect(sent.body).toEqual({ changes: [], cursor: 2, more: false })
  const got = await desktop(0)
  expect(got.body.changes).toEqual([
    { kind: "star", id: "s1", at: 10, deleted: false, data: { skill: "s1" } },
    { kind: "message", id: "m1", at: 10, deleted: false, data: { chat: "c1", text: "hi" } },
  ])
  expect((await desktop(got.body.cursor)).body).toEqual({ changes: [], cursor: 2, more: false })
  expect((await laptop(sent.body.cursor)).body.changes).toEqual([])
})

test("the newest change wins, and the loser gets the winner back", async () => {
  const { computer } = await start()
  const laptop = await computer("a@b.co")
  const desktop = await computer("a@b.co")
  await laptop(0, [star("s1", 20, "newer")])
  const late = await desktop(0, [star("s1", 10, "older")])
  expect(late.body.changes).toEqual([{ kind: "star", id: "s1", at: 20, deleted: false, data: { skill: "newer" } }])
  await desktop(late.body.cursor, [{ kind: "star", id: "s1", at: 30, deleted: true }])
  expect((await laptop(1)).body.changes).toEqual([{ kind: "star", id: "s1", at: 30, deleted: true, data: null }])
})

test("accounts never see each other's records", async () => {
  const { computer } = await start()
  await (await computer("a@b.co"))(0, [star("s1", 10)])
  expect((await (await computer("c@d.co"))(0)).body).toEqual({ changes: [], cursor: 0, more: false })
})

test("a long history comes in pages", async () => {
  const { computer } = await start()
  const laptop = await computer("a@b.co")
  await laptop(0, Array.from({ length: 1200 }, (_, n) => star(`s${n}`, n + 1)))
  const desktop = await computer("a@b.co")
  const pages: number[] = []
  for (let since = 0, more = true; more; ) {
    const { body } = await desktop(since)
    pages.push(body.changes.length)
    since = body.cursor
    more = body.more
  }
  expect(pages).toEqual([500, 500, 200])
})

test("sync needs a signed-in computer, and a bad change is skipped without holding up the rest", async () => {
  const { call, computer } = await start()
  expect(await call("/v1/sync", { since: 0, changes: [] }, "made-up")).toEqual({ status: 401, body: { error: "signed_out" } })
  const laptop = await computer("a@b.co")
  const bad = [{ kind: "password", id: "x", at: 1, data: {} }, { kind: "star", id: "x", at: 1 }, { kind: "star", id: "y", at: 1.5, data: {} }, { kind: "memory", id: "z", at: 1, data: { text: "x".repeat(1_000_001) } }]
  expect((await laptop(0, [...bad, star("s1", 10)])).body).toEqual({ changes: [], cursor: 1, more: false })
  expect((await (await computer("a@b.co"))(0)).body.changes.map((change: { id: string }) => change.id)).toEqual(["s1"])
})

const card = (at: number, front = "What is a limit?") => ({ kind: "card", id: "k1", at, data: { id: "k1", subject: "s1", front, back: "Where it heads", start: { days: 1 } } })
const review = (at: number, grade = 3) => ({ kind: "review", id: "r1", at, data: { id: "r1", card: "k1", at, day: "2026-12-24", grade, days: 2 } })
const gone = (kind: string, id: string, at: number) => ({ kind, id, at, deleted: true })

test("cards and reviews reach the other device, and a deleted card stays deleted", async () => {
  const { computer } = await start()
  const laptop = await computer("a@b.co")
  const phone = await computer("a@b.co")
  await laptop(0, [card(10), review(11)])
  expect((await phone(0)).body.changes).toEqual([{ ...card(10), deleted: false }, { ...review(11), deleted: false }])
  await phone(2, [card(20, "Edited"), gone("card", "k1", 30)])
  expect((await laptop(2, [card(25, "Edited late")])).body.changes).toEqual([{ ...gone("card", "k1", 30), data: null }])
})

test("a review never changes, and an undo holds even from a device whose clock is behind", async () => {
  const { computer } = await start()
  const laptop = await computer("a@b.co")
  const phone = await computer("a@b.co")
  await phone(0, [review(100, 3)])
  expect((await laptop(0, [review(200, 1)])).body.changes).toEqual([{ ...review(100, 3), deleted: false }])
  await laptop(1, [gone("review", "r1", 50)])
  expect((await phone(1, [review(300, 4)])).body.changes).toEqual([{ ...gone("review", "r1", 50), data: null }])
  expect((await laptop(0)).body.changes).toEqual([{ ...gone("review", "r1", 50), data: null }])
})

test("an undo that arrives before its review still wins", async () => {
  const { computer } = await start()
  const laptop = await computer("a@b.co")
  await laptop(0, [gone("review", "r1", 5)])
  expect((await laptop(1, [review(10)])).body.changes).toEqual([{ ...gone("review", "r1", 5), data: null }])
})

test("an app that only knows the older kinds syncs past pages of cards and reviews", async () => {
  const { computer } = await start()
  const phone = await computer("a@b.co")
  const old = await computer("a@b.co")
  await phone(0, [star("s1", 1), ...Array.from({ length: 600 }, (_, n) => ({ ...review(n), id: `r${n}` })), ...Array.from({ length: 600 }, (_, n) => ({ ...card(n), id: `k${n}` })), star("s2", 2)])
  const known = new Set(["subject", "file", "chat", "message", "stroke", "typed", "star", "setting", "memory"])
  const seen: string[] = []
  let since = 0
  for (let more = true; more; ) {
    const { body } = await old(since)
    seen.push(...body.changes.filter((change: { kind: string }) => known.has(change.kind)).map((change: { id: string }) => change.id))
    since = body.cursor
    more = body.more
  }
  expect(seen).toEqual(["s1", "s2"])
  expect((await old(since, [star("s3", 3)])).body).toEqual({ changes: [], cursor: 1203, more: false })
  expect((await phone(1202)).body.changes).toEqual([{ ...star("s3", 3), deleted: false }])
})
