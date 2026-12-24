import { afterEach, expect, test } from "bun:test"
import { startServer } from "./devices.ts"

const running: { stop: (now: boolean) => void }[] = []
afterEach(() => running.splice(0).forEach(server => server.stop(true)))

function start() {
  const started = startServer()
  running.push(started.server)
  const { call } = started
  const pair = async (token: string) => (await call("POST", "/v1/pair", undefined, token)).body as { id: string; code: string; device: string }
  const claim = (code: string, more: object = {}, token?: string) => call("POST", "/v1/pair/claim", { code, name: "Pixel", key, proof, ...more }, token)
  const state = async (id: string, token: string) => (await call("GET", `/v1/pair/${id}`, undefined, token)).body
  return { ...started, pair, claim, state }
}

const key = "k".repeat(43)
const proof = "p".repeat(43)
const expired = { status: 400, body: { error: "expired" } }

test("a scanned code signs the phone in and hands its key to the computer", async () => {
  const { call, signIn, pair, claim, state } = start()
  const laptop = await signIn("a@b.co")
  const { id, code, device } = await pair(laptop.token)
  expect(device).toBe(laptop.id)
  expect(Buffer.from(code, "base64url")).toHaveLength(16)
  expect(await state(id, laptop.token)).toEqual({ state: "waiting" })
  const phone = await claim(code)
  expect(phone).toEqual({ status: 200, body: { token: expect.any(String), email: "a@b.co", device: expect.stringMatching(/^[0-9a-f]{16}$/) } })
  expect(await state(id, laptop.token)).toEqual({ state: "claimed", device: phone.body.device, name: "Pixel", key, proof })
  const me = await call("GET", "/v1/me", undefined, phone.body.token)
  expect(me.body.computers).toEqual([expect.objectContaining({ id: laptop.id, device: "laptop", current: false }), expect.objectContaining({ id: phone.body.device, device: "Pixel", current: true })])
})

test("a code works once, for five minutes, and only until the next one", async () => {
  const { clock, signIn, pair, claim, state } = start()
  const { token } = await signIn("a@b.co")
  const used = await pair(token)
  const racing = await Promise.all([claim(used.code), claim(used.code), claim(used.code)])
  expect(racing.map(answer => answer.status).sort()).toEqual([200, 400, 400])
  expect(await claim(used.code)).toEqual(expired)
  const replaced = await pair(token)
  const late = await pair(token)
  expect(await claim(replaced.code)).toEqual(expired)
  expect(await state(replaced.id, token)).toEqual({ state: "expired" })
  clock.at += 5 * 60_000
  expect(await claim(late.code)).toEqual(expired)
  expect(await state(late.id, token)).toEqual({ state: "expired" })
})

test("guessing codes is stopped per address, even when the guesses arrive together", async () => {
  const { clock, signIn, pair, claim } = start()
  const { token } = await signIn("a@b.co")
  const guesses = await Promise.all(Array.from({ length: 30 }, () => claim("A".repeat(22))))
  expect(guesses.filter(answer => answer.status === 400)).toHaveLength(20)
  expect(guesses.filter(answer => answer.status === 429)).toHaveLength(10)
  expect((await claim((await pair(token)).code)).status).toBe(429)
  clock.at += 61 * 60_000
  expect((await claim((await pair(token)).code)).status).toBe(200)
})

test("a claim without a proper key and proof is refused and leaves the code unused", async () => {
  const { signIn, pair, claim } = start()
  const { code } = await pair((await signIn("a@b.co")).token)
  for (const bad of [{ key: "short" }, { proof: undefined }, { key: { toString: "x" } }, { code: 5 }]) expect(await claim(code, bad)).toEqual({ status: 400, body: { error: "bad_request" } })
  expect((await claim(code)).status).toBe(200)
})

test("only the computer that made a code can start or watch it", async () => {
  const { call, signIn, pair, claim, state } = start()
  const laptop = await signIn("a@b.co")
  const { id, code } = await pair(laptop.token)
  await claim(code)
  expect(await state(id, (await signIn("a@b.co")).token)).toEqual({ state: "expired" })
  expect(await state(id, (await signIn("c@d.co")).token)).toEqual({ state: "expired" })
  expect((await call("GET", `/v1/pair/${id}`)).status).toBe(401)
  expect((await call("POST", "/v1/pair")).status).toBe(401)
})

test("signing the computer out ends its code", async () => {
  const { call, signIn, pair, claim } = start()
  const { token } = await signIn("a@b.co")
  const { code } = await pair(token)
  await call("POST", "/v1/signout", {}, token)
  expect(await claim(code)).toEqual(expired)
})

test("a phone that pairs with a second computer stays one device, and another account's phone does not", async () => {
  const { call, signIn, pair, claim } = start()
  const laptop = await signIn("a@b.co")
  const desktop = await signIn("a@b.co", "desktop")
  const phone = (await claim((await pair(laptop.token)).code)).body
  expect((await claim((await pair(desktop.token)).code, {}, phone.token)).body).toEqual(phone)
  expect((await call("GET", "/v1/me", undefined, laptop.token)).body.computers).toHaveLength(3)
  const stranger = await signIn("c@d.co")
  const joined = (await claim((await pair(laptop.token)).code, {}, stranger.token)).body
  expect(joined.token).not.toBe(stranger.token)
  expect(joined.email).toBe("a@b.co")
})

test("a computer can sign its phone out, but never another account's device", async () => {
  const { call, signIn, pair, claim, state } = start()
  const laptop = await signIn("a@b.co")
  const stranger = await signIn("c@d.co")
  const { id, code } = await pair(laptop.token)
  const phone = (await claim(code)).body
  expect(await call("POST", "/v1/signout", { device: phone.device }, stranger.token)).toEqual({ status: 404, body: { error: "not_found" } })
  for (const device of ["", 5, {}]) expect((await call("POST", "/v1/signout", { device }, laptop.token)).status).toBe(404)
  expect((await call("GET", "/v1/me", undefined, phone.token)).status).toBe(200)
  expect((await call("POST", "/v1/signout", { device: phone.device }, laptop.token)).status).toBe(200)
  expect((await call("GET", "/v1/me", undefined, phone.token)).status).toBe(401)
  expect((await call("GET", "/v1/me", undefined, laptop.token)).status).toBe(200)
  expect(await state(id, laptop.token)).toEqual({ state: "expired" })
})
