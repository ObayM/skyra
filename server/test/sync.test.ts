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
