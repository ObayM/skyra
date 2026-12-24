import { expect, test } from "bun:test"
import { hostEnd } from "../../../helper/src/wire.ts"
import nacl from "../../../helper/vendor/nacl.js"
import { openLink } from "../../src/live/link"
import type { Socket } from "../../src/live/link"
import { fakeClock } from "../data/account"

const host = "0123456789abcdef"
const hex = (bytes: Uint8Array) => Buffer.from(bytes).toString("hex")

function wired({ status = 200 } = {}) {
  const computer = nacl.box.keyPair()
  const phone = nacl.box.keyPair()
  const clock = fakeClock()
  const sockets: (Socket & { sent: any[] })[] = []
  const link = openLink({
    server: "https://skyra.test",
    account: { token: "t", host, hostKey: hex(computer.publicKey), secretKey: hex(phone.secretKey) },
    nacl,
    clock,
    fetch: (async () => new Response(null, { status })) as unknown as typeof fetch,
    dial(url, headers) {
      expect([url, headers.authorization]).toEqual(["wss://skyra.test/v1/link", "Bearer t"])
      const sent: any[] = []
      const socket = { sent, send: (text: string) => void sent.push(JSON.parse(text)), close() {}, onopen: null, onmessage: null, onclose: null, onerror: null }
      sockets.push(socket)
      return socket
    },
  })
  const end = hostEnd(nacl, phone.publicKey, computer.secretKey, () => ({ name: "laptop", agents: {} as never, subjects: ["s1"] }))
  const socket = () => sockets.at(-1)!
  const say = (frame: object) => socket().onmessage?.({ data: JSON.stringify(frame) })
  const drop = (code = 1006) => socket().onclose?.({ code })
  const read = () => socket().sent.splice(0).map(({ to, body }) => (expect(to).toBe(host), end.open(body)))
  function welcome() {
    const hello = read().at(-1)
    if (!hello || !("answer" in hello)) throw new Error("no hello")
    say({ from: host, body: hello.answer })
    return read().map(heard => (heard && "message" in heard ? heard.message : heard))
  }
  return { link, clock, sockets, socket, say, drop, read, welcome, tell: (message: any) => say({ from: host, body: end.seal(message) }) }
}

const send = (id: string) => ({ type: "send" as const, chat: "c1", id, text: "Hi", language: "en", notation: "latin" })

test("what the computer hasn't taken goes again after every welcome, in order, until it is", () => {
  const { link, socket, drop, clock, welcome, tell, read } = wired()
  link.talk.follow("c1", 7)
  link.talk.deliver(send("question-1"))
  link.foreground()
  socket().onopen?.({})
  expect(welcome()).toEqual([{ type: "resume", chats: [{ chat: "c1", after: 7 }] }, send("question-1")])
  expect(link.state).toMatchObject({ phase: "ready", name: "laptop", subjects: ["s1"] })
  drop()
  expect(link.state.phase).toBe("connecting")
  clock.pass(1000)
  socket().onopen?.({})
  expect(welcome()).toHaveLength(2)
  tell({ type: "took", id: "question-1" })
  link.talk.saved("c1", 9)
  link.talk.saved("c1", 9)
  expect(read()).toMatchObject([{ message: { type: "ack", chat: "c1", seq: 9 } }])
  drop()
  clock.pass(1000)
  socket().onopen?.({})
  expect(welcome()).toEqual([{ type: "resume", chats: [{ chat: "c1", after: 9 }] }])
})

test("a computer that doesn't answer in 5 seconds is away, and is asked again with growing waits", () => {
  const { link, clock, sockets, socket, welcome, read, say } = wired()
  link.foreground()
  socket().onopen?.({})
  clock.pass(4999)
  expect(link.state.phase).toBe("connecting")
  clock.pass(1)
  expect(link.state.phase).toBe("away")
  expect(read()).toHaveLength(2)
  clock.pass(5000)
  expect(clock.waits()).toEqual([1000])
  for (const wait of [1000, 2000, 4000]) {
    expect(clock.waits()).toEqual([wait])
    clock.pass(wait)
    socket().onopen?.({})
    clock.pass(5000)
    clock.pass(5000)
  }
  clock.pass(8000)
  socket().onopen?.({})
  expect(sockets).toHaveLength(5)
  welcome()
  expect(link.state.phase).toBe("ready")
  say({ type: "away", device: host })
  expect(link.state.phase).toBe("away")
  say({ type: "here", device: host })
  welcome()
  expect(link.state.phase).toBe("ready")
})

test("a question with no answer in 5 seconds, or 30 quiet seconds, tests the link", () => {
  const { link, clock, socket, welcome, read, tell } = wired()
  link.foreground()
  socket().onopen?.({})
  welcome()
  clock.pass(30_000)
  expect(link.state.phase).toBe("ready")
  welcome()
  link.talk.deliver(send("question-1"))
  read()
  clock.pass(5000)
  expect(welcome()).toHaveLength(2)
  tell({ type: "took", id: "question-1" })
  clock.pass(5000)
  expect(read()).toEqual([])
})

test("the link rests in the background and comes back at once", () => {
  const { link, clock, sockets, socket, welcome, drop } = wired()
  link.foreground()
  socket().onopen?.({})
  welcome()
  link.background()
  expect(clock.waits()).toEqual([])
  link.foreground()
  expect(sockets).toHaveLength(2)
  for (let time = 0; time < 9; time++) {
    drop()
    clock.pass(60_000)
  }
  drop()
  expect(clock.waits()).toEqual([60_000])
  link.foreground()
  expect(sockets).toHaveLength(12)
})

test("replaced, flooded and signed out each end the link their own way", async () => {
  const replaced = wired()
  replaced.link.foreground()
  replaced.socket().onopen?.({})
  replaced.drop(4001)
  expect(replaced.clock.waits()).toEqual([])
  expect(replaced.link.state.phase).toBe("away")

  const flooded = wired()
  flooded.link.foreground()
  flooded.socket().onopen?.({})
  flooded.drop(1008)
  expect(flooded.clock.waits()).toEqual([60_000])

  const out = wired()
  out.link.foreground()
  out.socket().onopen?.({})
  out.drop(4003)
  expect(out.link.state.phase).toBe("signedOut")
  out.link.foreground()
  expect(out.sockets).toHaveLength(1)

  const refused = wired({ status: 401 })
  refused.link.foreground()
  refused.drop()
  await Bun.sleep(1)
  expect(refused.link.state.phase).toBe("signedOut")
  expect(refused.clock.waits()).toEqual([])
})
