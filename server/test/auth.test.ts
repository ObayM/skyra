import { afterEach, expect, test } from "bun:test"
import { serve } from "../main.ts"

const running: { stop: () => void }[] = []
afterEach(() => running.splice(0).forEach(server => server.stop()))

function start(clock = { at: 1_000_000 }) {
  const sent: { to: string; code: string }[] = []
  const { server } = serve({ db: ":memory:", secret: "test", port: 0, now: () => clock.at, mail: async (to, code) => void sent.push({ to, code }) })
  running.push(server)
  const call = async (method: string, path: string, body?: object, token?: string) => {
    const response = await fetch(`http://localhost:${server.port}${path}`, {
      method,
      headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    })
    return { status: response.status, body: await response.json() }
  }
  return { call, sent, clock }
}

const wrong = (code: string) => String((Number(code) + 1) % 1_000_000).padStart(6, "0")

test("an emailed code signs a computer in, and sign out ends only that computer", async () => {
  const { call, sent } = start()
  expect(await call("POST", "/v1/code", { email: " Learner@Example.com " })).toEqual({ status: 200, body: {} })
  expect(sent).toEqual([{ to: "learner@example.com", code: expect.stringMatching(/^\d{6}$/) }])
  const first = await call("POST", "/v1/verify", { email: "learner@example.com", code: sent[0].code, device: "laptop" })
  expect(first).toEqual({ status: 200, body: { token: expect.any(String), email: "learner@example.com" } })
  expect((await call("POST", "/v1/verify", { email: "learner@example.com", code: sent[0].code })).body).toEqual({ error: "expired" })
  await call("POST", "/v1/code", { email: "learner@example.com" })
  const second = await call("POST", "/v1/verify", { email: "learner@example.com", code: sent[1].code, device: "desktop" })
  const me = await call("GET", "/v1/me", undefined, second.body.token)
  expect(me.body).toEqual({ email: "learner@example.com", computers: [expect.objectContaining({ device: "laptop", current: false }), expect.objectContaining({ device: "desktop", current: true })], profile: null })
  expect(await call("POST", "/v1/signout", {}, first.body.token)).toEqual({ status: 200, body: {} })
  expect((await call("GET", "/v1/me", undefined, first.body.token)).status).toBe(401)
  expect((await call("GET", "/v1/me", undefined, second.body.token)).status).toBe(200)
})

test("a wrong code counts, the fifth wrong one ends the code, and an old code expires", async () => {
  const { call, sent, clock } = start()
  await call("POST", "/v1/code", { email: "a@b.co" })
  for (let n = 1; n < 5; n++) expect((await call("POST", "/v1/verify", { email: "a@b.co", code: wrong(sent[0].code) })).body).toEqual({ error: "wrong_code" })
  expect((await call("POST", "/v1/verify", { email: "a@b.co", code: wrong(sent[0].code) })).body).toEqual({ error: "expired" })
  expect((await call("POST", "/v1/verify", { email: "a@b.co", code: sent[0].code })).body).toEqual({ error: "expired" })
  await call("POST", "/v1/code", { email: "a@b.co" })
  clock.at += 11 * 60_000
  expect((await call("POST", "/v1/verify", { email: "a@b.co", code: sent[1].code })).body).toEqual({ error: "expired" })
})

test("codes are limited per email each hour, and a bad email or token is refused", async () => {
  const { call, sent, clock } = start()
  expect(await call("POST", "/v1/code", { email: "not an email" })).toEqual({ status: 400, body: { error: "bad_email" } })
  for (let n = 0; n < 5; n++) expect((await call("POST", "/v1/code", { email: "a@b.co" })).status).toBe(200)
  expect(await call("POST", "/v1/code", { email: "a@b.co" })).toEqual({ status: 429, body: { error: "too_many" } })
  clock.at += 61 * 60_000
  expect((await call("POST", "/v1/code", { email: "a@b.co" })).status).toBe(200)
  expect(sent).toHaveLength(6)
  expect(await call("GET", "/v1/me", undefined, "made-up")).toEqual({ status: 401, body: { error: "signed_out" } })
  expect((await call("GET", "/v1/nothing")).status).toBe(404)
})

test("a mail that fails to send says so", async () => {
  const { server } = serve({ db: ":memory:", secret: "test", port: 0, mail: async () => Promise.reject(new Error("down")) })
  running.push(server)
  const response = await fetch(`http://localhost:${server.port}/v1/code`, { method: "POST", body: JSON.stringify({ email: "a@b.co" }) })
  expect([response.status, await response.json()]).toEqual([502, { error: "mail" }])
})
