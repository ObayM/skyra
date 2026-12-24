import { afterAll, afterEach, expect, test } from "bun:test"
import { writeFileSync } from "node:fs"
import { join } from "node:path"
import { markKey, readHost } from "../src/phones.ts"
import { removeTempDirs } from "./fakes/kit.ts"
import { endDesks, fakeAgent, joined, opening, sending, until } from "./fakes/phone.ts"

afterEach(endDesks)
afterAll(removeTempDirs)

test("a paired phone gets a whole reply from the fake agent", async () => {
  const { phone, welcome } = await joined({ agent: fakeAgent })
  expect(welcome.agents.claude.status).toBe("checking")
  phone.say(opening())
  const id = crypto.randomUUID()
  phone.say(sending("teach me", id))
  await phone.heard.waitFor(message => message.type === "took" && message.id === id)
  await phone.done("c1")
  const events = phone.events("c1")
  expect(phone.text("c1")).toContain("Drag the planet outward and watch its year.")
  expect(events.map(({ event }) => event.type).filter((type, at, all) => type !== all[at - 1])).toEqual(["ready", "text", "drawing", "scene", "text", "done"])
  expect(events.map(({ seq }) => seq)).toEqual(events.map((_, at) => events[0].seq + at))
  expect(events.length).toBeLessThan(80)
  const { agents } = phone.heard.events.findLast(message => message.type === "agents")
  expect(agents.claude).toMatchObject({ status: "ready", version: "fake" })
  expect(agents.claude.models[0].id).toBe("opus")
  expect(agents.claude).not.toHaveProperty("path")
}, 20_000)

test("a phone that drops off mid reply catches up", async () => {
  const { desk, phone } = await joined({ agent: fakeAgent })
  phone.say(opening())
  phone.say(sending("teach me"))
  await until(() => phone.text("c1").length > 20)
  phone.hangUp()
  const { seq: after } = phone.events("c1").at(-1)!
  await Bun.sleep(1500)
  await phone.dial()
  await phone.greet([{ chat: "c1", after }])
  await phone.done("c1")
  const seqs = phone.events("c1").map(({ seq }) => seq)
  expect(seqs).toEqual(seqs.map((_, at) => seqs[0] + at))
  expect(phone.text("c1")).toContain("The magnetic quantum number")
  expect(desk.lines()).toEqual([])
}, 20_000)

test("the same send twice is asked once, also after a new connection", async () => {
  const { desk, phone } = await joined()
  phone.say(opening())
  const send = sending("hi")
  phone.say(send)
  phone.say(send)
  await phone.done("c1")
  phone.hangUp()
  await phone.dial()
  await phone.greet()
  const before = phone.heard.of("took").length
  phone.say(send)
  await until(() => phone.heard.of("took").length > before)
  expect(before).toBe(2)
  expect(desk.linesOf("send")).toHaveLength(1)
})

test("a phone paired later counts at once, with its own chats", async () => {
  const { desk, phone } = await joined()
  const second = await desk.pair()
  await second.join()
  phone.say(opening())
  second.say(opening())
  phone.say(sending("one"))
  second.say(sending("two"))
  await phone.done("c1")
  await second.done("c1")
  expect([phone.text("c1"), second.text("c1")]).toEqual(["You said one", "You said two"])
})

test("the relay goes away and comes back", async () => {
  const { desk, phone } = await joined()
  phone.say(opening())
  phone.say(sending("one"))
  await phone.done("c1")
  const { seq: after } = phone.events("c1").at(-1)!
  const { port } = desk.server
  const account = await desk.call("GET", "/v1/me", undefined, desk.token)
  expect(account.status).toBe(200)
  desk.server.stop(true)
  await Bun.sleep(300)
  const seats = { [`Bearer ${desk.token}`]: desk.id, [`Bearer ${phone.token}`]: phone.device }
  const stand = relayAt(port!, seats)
  try {
    await phone.dial()
    await phone.greet([{ chat: "c1", after }])
    phone.say(sending("two"))
    await phone.done("c1", 2)
    expect(phone.text("c1")).toBe("You said oneYou said two")
  } finally {
    stand.stop(true)
  }
}, 20_000)

function relayAt(port: number, seats: Record<string, string>) {
  const sockets = new Map<string, Bun.ServerWebSocket<{ device: string }>>()
  return Bun.serve<{ device: string }>({
    port,
    fetch: (request, server) => (server.upgrade(request, { data: { device: seats[request.headers.get("authorization")!] } }) ? undefined : new Response("", { status: 400 })),
    websocket: {
      open: socket => void sockets.set(socket.data.device, socket),
      message(socket, data) {
        const { to, body } = JSON.parse(String(data))
        sockets.get(to)?.send(JSON.stringify({ from: socket.data.device, body }))
      },
    },
  })
}

test("the agent starts for a phone, rests when it's quiet and comes back with the chat", async () => {
  const { desk, phone } = await joined({ idle: 400 })
  await Bun.sleep(200)
  expect(desk.lines()).toEqual([])
  phone.say(opening("c1", { exam: { difficulty: "hard", scope: "", count: 2, marks: [], finished: false } }))
  phone.say(sending("exam"))
  await phone.done("c1")
  phone.say(sending("hang"))
  await until(() => desk.linesOf("send").length === 2)
  await Bun.sleep(700)
  phone.say({ type: "stop", chat: "c1" })
  await phone.done("c1", 2)
  expect(desk.linesOf("started")).toHaveLength(1)
  for (let greets = 0; greets < 7; greets++) {
    await phone.greet([{ chat: "c1", after: phone.events("c1").at(-1)!.seq }])
    await Bun.sleep(100)
  }
  phone.say(sending("again"))
  await phone.done("c1", 3)
  expect(desk.linesOf("started")).toHaveLength(2)
  expect(desk.linesOf("open").at(-1)).toMatchObject({ resume: "s-1", exam: { marks: [{ number: 1, result: "right", concept: "Limits" }] } })
})

test("an agent that crashes ends the reply and the next message starts it again", async () => {
  const { desk, phone } = await joined()
  phone.say(opening())
  phone.say(sending("crash"))
  await phone.done("c1")
  expect(phone.events("c1").slice(-2).map(({ event }) => event)).toEqual([{ type: "error", kind: "unknown" }, { type: "done", session: null }])
  phone.say(sending("junk"))
  await phone.done("c1", 2)
  expect(phone.text("c1")).toBe("You said junk")
  expect(desk.linesOf("started")).toHaveLength(2)
})

test("another model waits for the running reply, the same one changes nothing", async () => {
  const { desk, phone } = await joined()
  phone.say(opening())
  phone.say(sending("hang"))
  phone.say(opening())
  phone.say(opening("c1", { model: "opus" }))
  phone.say({ type: "plan", chat: "c1", plan: { title: "Waves", concepts: [{ name: "Period", earned: true }] } })
  await until(() => desk.linesOf("plan").length)
  expect(desk.linesOf("open")).toHaveLength(1)
  phone.say({ type: "stop", chat: "c1" })
  await until(() => desk.linesOf("open").length === 2)
  expect(desk.linesOf("open")[1]).toMatchObject({ model: "opus", resume: "s-1", plan: { title: "Waves", concepts: [{ name: "Period", earned: true }] } })
})

test("closing a chat waits for its reply", async () => {
  const { desk, phone } = await joined()
  phone.say(opening())
  phone.say(sending("hang"))
  phone.say({ type: "close", chat: "c1" })
  phone.say({ type: "title", chat: "c1", text: "waves", provider: "claude", model: "", effort: "" })
  await until(() => desk.linesOf("title").length)
  expect(desk.linesOf("close")).toEqual([])
  phone.say({ type: "stop", chat: "c1" })
  await until(() => desk.linesOf("close").length)
  phone.say(sending("hello?"))
  await phone.heard.waitFor(message => message.type === "problem" && message.kind === "not_open")
})

test("a host that lost its memory says what is lost", async () => {
  const { desk, phone } = await joined()
  await phone.greet([{ chat: "c9", after: 12 }])
  expect(await phone.heard.waitFor(message => message.type === "lost")).toEqual({ type: "lost", chat: "c9" })
  expect(desk.lines()).toEqual([])
})

test("the computer's API key goes to the phone it was sent to, and only there", async () => {
  const { desk, phone } = await joined()
  const other = await desk.pair()
  await other.join()
  const config = { preset: "openrouter", baseUrl: "https://openrouter.ai/api/v1", key: "sk-test" }
  writeFileSync(join(desk.dir, "api.json"), JSON.stringify(config))
  markKey(desk.dir, phone.device, "asked")
  await phone.heard.waitFor(message => message.type === "key")
  expect(phone.heard.of("key")).toEqual([{ type: "key", ...config }])
  phone.say({ type: "key_kept" })
  await until(() => readHost(desk.dir)!.phones.find(({ device }) => device === phone.device)!.apiKey === "kept")
  phone.hangUp()
  await Bun.sleep(1_200)
  await phone.dial()
  await phone.greet()
  await Bun.sleep(100)
  expect(phone.heard.of("key")).toHaveLength(1)
  expect(other.heard.of("key")).toEqual([])
}, 10_000)
