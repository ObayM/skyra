import { afterEach, expect, spyOn, test } from "bun:test"
import { connect as dial } from "node:net"
import { startServer } from "./devices.ts"

const running: { stop: (now: boolean) => void }[] = []
afterEach(() => running.splice(0).forEach(server => server.stop(true)))

function start() {
  const started = startServer()
  running.push(started.server)
  const connect = async (token: string) => {
    const socket = new WebSocket(started.url("/v1/link").replace("http", "ws"), { headers: { authorization: `Bearer ${token}` } } as never)
    const got: any[] = []
    const waiting: (() => void)[] = []
    const wake = () => waiting.splice(0).forEach(resolve => resolve())
    let ended: number | null = null
    socket.onmessage = event => (got.push(JSON.parse(event.data)), wake())
    socket.onclose = event => ((ended = event.code), wake())
    await new Promise((resolve, reject) => ((socket.onopen = resolve), (socket.onerror = reject)))
    const next = async () => {
      while (!got.length && ended === null) await new Promise<void>(resolve => waiting.push(resolve))
      return got.shift() ?? { closed: ended }
    }
    const say = (to: string, body: string) => socket.send(JSON.stringify({ to, body }))
    return { socket, next, say, close: () => socket.close() }
  }
  const status = async (token?: string) => {
    const headers = { connection: "Upgrade", upgrade: "websocket", "sec-websocket-version": "13", "sec-websocket-key": "dGhlIHNhbXBsZSBub25jZQ==", ...(token ? { authorization: `Bearer ${token}` } : {}) }
    return (await fetch(started.url("/v1/link"), { headers })).status
  }
  return { ...started, connect, status }
}

async function pairUp() {
  const started = start()
  const laptop = await started.signIn("a@b.co")
  const phone = await started.signIn("a@b.co", "phone")
  const laptopLink = await started.connect(laptop.token)
  const phoneLink = await started.connect(phone.token)
  expect(await laptopLink.next()).toEqual({ type: "here", device: phone.id })
  expect(await phoneLink.next()).toEqual({ type: "here", device: laptop.id })
  return { ...started, laptop, phone, laptopLink, phoneLink }
}

test("two devices of an account talk, and each hears the other come and go", async () => {
  const { connect, laptop, phone, laptopLink, phoneLink } = await pairUp()
  phoneLink.say(laptop.id, "aGVsbG8=")
  expect(await laptopLink.next()).toEqual({ from: phone.id, body: "aGVsbG8=" })
  laptopLink.say(phone.id, "aGk=")
  expect(await phoneLink.next()).toEqual({ from: laptop.id, body: "aGk=" })
  laptopLink.close()
  expect(await phoneLink.next()).toEqual({ type: "away", device: laptop.id })
  phoneLink.say(laptop.id, "bG9zdA==")
  expect(await phoneLink.next()).toEqual({ type: "away", device: laptop.id })
  const back = await connect(laptop.token)
  expect(await back.next()).toEqual({ type: "here", device: phone.id })
  expect(await phoneLink.next()).toEqual({ type: "here", device: laptop.id })
})

test("the server says who a message is from, whatever the sender claims", async () => {
  const { laptop, phone, laptopLink, phoneLink } = await pairUp()
  phoneLink.socket.send(JSON.stringify({ to: laptop.id, from: laptop.id, type: "here", body: "eA==" }))
  expect(await laptopLink.next()).toEqual({ from: phone.id, body: "eA==" })
})

test("a device of another account looks away and hears nothing", async () => {
  const { signIn, connect, laptop, phone, laptopLink, phoneLink } = await pairUp()
  const stranger = await connect((await signIn("c@d.co")).token)
  stranger.say(laptop.id, "ZXZpbA==")
  expect(await stranger.next()).toEqual({ type: "away", device: laptop.id })
  phoneLink.say(laptop.id, "b2s=")
  expect(await laptopLink.next()).toEqual({ from: phone.id, body: "b2s=" })
})

test("a link needs a signed-in device and a real upgrade", async () => {
  const { status, signIn, call, connect } = start()
  const { token } = await signIn("a@b.co")
  expect(await status()).toBe(401)
  expect(await status("made-up")).toBe(401)
  expect((await call("GET", "/v1/link", undefined, token)).status).toBe(400)
  await call("POST", "/v1/signout", {}, token)
  expect(await status(token)).toBe(401)
  expect(connect(token)).rejects.toBeDefined()
})

test("signing a device out closes its link at once", async () => {
  const { call, laptop, phone, laptopLink, phoneLink } = await pairUp()
  await call("POST", "/v1/signout", { device: phone.id }, laptop.token)
  phoneLink.say(laptop.id, "bGF0ZQ==")
  expect(await phoneLink.next()).toEqual({ closed: 4003 })
  expect(await laptopLink.next()).toEqual({ type: "away", device: phone.id })
  laptopLink.say(phone.id, "eA==")
  expect(await laptopLink.next()).toEqual({ type: "away", device: phone.id })
})

test("deleting the account closes every link", async () => {
  const { call, laptop, phone, laptopLink, phoneLink } = await pairUp()
  await call("DELETE", "/v1/me", undefined, laptop.token)
  expect(await phoneLink.next()).toEqual({ type: "away", device: laptop.id })
  expect(await phoneLink.next()).toEqual({ closed: 4003 })
  expect(await laptopLink.next()).toEqual({ closed: 4003 })
  expect((await call("GET", "/v1/me", undefined, phone.token)).status).toBe(401)
})

test("a newer link of the same device replaces the older one", async () => {
  const { connect, laptop, phone, laptopLink, phoneLink } = await pairUp()
  const newer = await connect(phone.token)
  expect(await phoneLink.next()).toEqual({ closed: 4001 })
  expect(await newer.next()).toEqual({ type: "here", device: laptop.id })
  expect(await laptopLink.next()).toEqual({ type: "here", device: phone.id })
  laptopLink.say(phone.id, "eA==")
  expect(await newer.next()).toEqual({ from: laptop.id, body: "eA==" })
})

test("an account has at most eight links, and a device can still replace its own", async () => {
  const { signIn, connect, status, clock } = start()
  const devices = []
  for (let n = 0; n < 9; n++) {
    clock.at += 61 * 60_000
    devices.push(await signIn("a@b.co"))
  }
  for (const { token } of devices.slice(0, 8)) await connect(token)
  expect(await status(devices[8].token)).toBe(429)
  await connect(devices[0].token)
  expect(await status((await signIn("c@d.co")).token)).toBe(101)
})

test("a malformed frame closes the link", async () => {
  const { signIn, connect } = start()
  const { token, id } = await signIn("a@b.co")
  for (const bad of ["not json", "null", "[]", JSON.stringify({ to: id }), JSON.stringify({ to: "__proto__", body: "" }), JSON.stringify({ to: id, body: 5 }), new Uint8Array([1, 2])]) {
    const link = await connect(token)
    link.socket.send(bad)
    expect(await link.next()).toEqual({ closed: 1008 })
  }
})

test("a frame near 12 MB passes and a bigger one closes the link", async () => {
  const { laptop, phone, laptopLink, phoneLink } = await pairUp()
  const body = "A".repeat(12 * 1024 * 1024 - 100)
  phoneLink.say(laptop.id, body)
  const got = await laptopLink.next()
  expect([got.from, got.body.length]).toEqual([phone.id, body.length])
  phoneLink.say(laptop.id, "A".repeat(12 * 1024 * 1024))
  expect((await phoneLink.next()).closed).toBeGreaterThanOrEqual(1006)
  expect(await laptopLink.next()).toEqual({ type: "away", device: phone.id })
})

test("a flood of small frames closes the link, and reconnecting doesn't reset the count", async () => {
  const { clock, status, connect, laptop, phone, laptopLink, phoneLink } = await pairUp()
  for (let n = 0; n < 6001; n++) phoneLink.say(laptop.id, "eA==")
  expect(await phoneLink.next()).toEqual({ closed: 1008 })
  expect(await status(phone.token)).toBe(429)
  let last
  do last = await laptopLink.next()
  while (last.from)
  expect(last).toEqual({ type: "away", device: phone.id })
  clock.at += 60_000
  await connect(phone.token)
})

test("too many bytes in a minute close the link", async () => {
  const { phoneLink } = await pairUp()
  const nobody = "0".repeat(16)
  for (let n = 0; n < 6; n++) phoneLink.say(nobody, "A".repeat(11 * 1024 * 1024))
  for (let n = 0; n < 5; n++) expect(await phoneLink.next()).toEqual({ type: "away", device: nobody })
  expect(await phoneLink.next()).toEqual({ closed: 1008 })
})

test("a device that stops reading is closed", async () => {
  const { server, laptop, laptopLink, phoneLink } = await pairUp()
  const stuck = dial(server.port!, "localhost")
  running.push({ stop: () => stuck.destroy() })
  stuck.on("error", () => {})
  stuck.write(`GET /v1/link HTTP/1.1\r\nHost: localhost\r\nConnection: Upgrade\r\nUpgrade: websocket\r\nSec-WebSocket-Version: 13\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nAuthorization: Bearer ${laptop.token}\r\n\r\n`)
  stuck.once("connect", () => stuck.pause())
  expect(await laptopLink.next()).toEqual({ closed: 4001 })
  expect(await phoneLink.next()).toEqual({ type: "here", device: laptop.id })
  for (let n = 0; n < 5; n++) phoneLink.say(laptop.id, "A".repeat(11 * 1024 * 1024))
  expect(await phoneLink.next()).toEqual({ type: "away", device: laptop.id })
})

test("nothing passed along reaches the log", async () => {
  const logs = (["log", "error", "warn", "info"] as const).map(name => spyOn(console, name))
  const { laptop, laptopLink, phoneLink } = await pairUp()
  phoneLink.say(laptop.id, "c2VjcmV0")
  await laptopLink.next()
  phoneLink.socket.send("secret garbage")
  await phoneLink.next()
  for (const log of logs) {
    expect(log).not.toHaveBeenCalled()
    log.mockRestore()
  }
})
