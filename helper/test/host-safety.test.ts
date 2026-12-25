import { afterAll, afterEach, expect, test } from "bun:test"
import { mkdirSync, readFileSync, renameSync, symlinkSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { startHost } from "../src/host.ts"
import nacl from "../vendor/nacl.js"
import { removeTempDirs, tempDir } from "./fakes/kit.ts"
import { endDesks, joined, opening, phoneAt, recorder, sending, until } from "./fakes/phone.ts"

afterEach(endDesks)
afterAll(removeTempDirs)

function addSubject(dir: string, subject: object) {
  writeFileSync(join(dir, "subjects.json"), JSON.stringify({ subjects: [subject] }))
}

test("a replayed frame does nothing", async () => {
  const { desk, phone } = await joined()
  phone.say(opening())
  phone.say(sending("hi"))
  await phone.done("c1")
  const welcomes = phone.raw.length
  for (const body of [...phone.sent]) phone.put(body)
  phone.say(sending("last"))
  await phone.done("c1", 2)
  expect(desk.linesOf("send").map(line => line.text)).toEqual(["hi", "last"])
  expect(desk.linesOf("open")).toHaveLength(1)
  expect(phone.heard.of("welcome")).toHaveLength(1)
  expect(phone.raw.length).toBeGreaterThan(welcomes)
})

test("a device that isn't paired gets no answer", async () => {
  const { desk } = await joined()
  const stranger = await desk.signIn("a@b.co", "phone")
  const { publicKey } = JSON.parse(readFileSync(join(desk.dir, "host.json"), "utf8"))
  const phone = phoneAt(desk.address, stranger.token, stranger.id, desk.id, Buffer.from(publicKey, "base64url"), nacl.box.keyPair().secretKey)
  await phone.dial()
  await expect(phone.greet([], 6)).rejects.toThrow("no welcome")
  expect(phone.raw).toEqual([])
}, 20_000)

test("a paired device with another key gets no answer", async () => {
  const { desk, phone } = await joined()
  const { publicKey } = JSON.parse(readFileSync(join(desk.dir, "host.json"), "utf8"))
  phone.hangUp()
  const thief = phoneAt(desk.address, phone.token, phone.device, desk.id, Buffer.from(publicKey, "base64url"), nacl.box.keyPair().secretKey)
  await thief.dial()
  await expect(thief.greet([], 6)).rejects.toThrow("no welcome")
  expect(thief.raw).toEqual([])
}, 20_000)

test("a phone taken out of host.json is cut off and its chats are closed", async () => {
  const { desk, phone } = await joined()
  phone.say(opening())
  phone.say(sending("hang"))
  await until(() => desk.linesOf("send").length)
  const file = join(desk.dir, "host.json")
  const host = JSON.parse(readFileSync(file, "utf8"))
  writeFileSync(`${file}.tmp`, JSON.stringify({ ...host, phones: [] }))
  renameSync(`${file}.tmp`, file)
  await until(() => desk.linesOf("close").length)
  const heard = phone.raw.length
  phone.say(sending("still here?"))
  await Bun.sleep(300)
  expect(desk.linesOf("send")).toHaveLength(1)
  expect(phone.raw).toHaveLength(heard)
})

test("pictures come only from the figures folder", async () => {
  const { desk, phone } = await joined()
  const png = Buffer.from("89504e470d0a1a0a00ff", "hex")
  mkdirSync(join(desk.dir, "figures"))
  writeFileSync(join(desk.dir, "figures/ab12.png"), png)
  writeFileSync(join(desk.dir, "secret.png"), "secret")
  symlinkSync(join(desk.dir, "secret.png"), join(desk.dir, "figures/link.png"))
  const ask = async (src: string) => {
    const id = crypto.randomUUID()
    phone.say({ type: "picture", id, src })
    return phone.heard.waitFor(message => message.type === "picture" && message.id === id)
  }
  for (const src of ["/figures/ab12.png", "/ab12.png"]) expect(await ask(src)).toMatchObject({ mime: "image/png", data: png.toString("base64") })
  for (const src of ["/figures/link.png", "/figures/none.png", "/secret.png"]) expect(await ask(src)).toMatchObject({ missing: true })
  const before = phone.heard.of("picture").length
  for (const src of ["/figures/../secret.png", "/figures/..%2fsecret.png", "/../account.json", "/etc/passwd", "../secret.png", "/figures/a/../../secret.png", "/figures/ab12.png\0.txt"]) phone.say({ type: "picture", id: crypto.randomUUID(), src })
  await ask("/figures/ab12.png")
  expect(phone.heard.of("picture")).toHaveLength(before + 1)
})

test("the computer fills in the places, and none of them reach the phone", async () => {
  const { desk, phone } = await joined()
  const folder = tempDir("books-")
  addSubject(desk.dir, { id: "s1", name: "Physics", folder, field: "physics" })
  phone.say({ ...opening("c1", { subject: "s1", cwd: "/etc", folder: "/etc", memory: "/etc/passwd", command: "sh", env: { A: "1" }, plan: { title: "Waves", concepts: [{ name: "Period", path: "/etc" }] } }) } as never)
  phone.say(opening("c2", { resume: "abc-1" }))
  phone.say(sending("gone"))
  await phone.done("c1")
  await phone.heard.waitFor(message => message.type === "event" && message.chat === "c2")
  expect(desk.linesOf("open")).toEqual([
    { type: "open", phone: true, chat: `${phone.device}-c1`, cwd: folder, folder, name: "Physics", field: "physics", memory: join(folder, ".skyra/memory.md"), provider: "claude", model: "sonnet", effort: "low", language: "en", notation: "latin", guess: true, pronouns: "", plan: { title: "Waves", concepts: [{ name: "Period" }] } },
    { type: "open", phone: true, chat: `${phone.device}-c2`, cwd: join(desk.dir, "free"), memory: join(desk.dir, "memory.md"), provider: "claude", model: "sonnet", effort: "low", language: "en", notation: "latin", guess: true, pronouns: "", resume: "abc-1" },
  ].map(({ pronouns, ...line }) => line))
  expect(phone.events("c1").map(({ event }) => event)).toContainEqual({ type: "error", kind: "no_claude" })
  const heard = JSON.stringify(phone.heard.events)
  for (const hidden of [desk.dir, folder, "/secret", "maths"]) expect(heard).not.toContain(hidden)
})

test("an unknown subject or a missing folder is a problem", async () => {
  const { desk, phone, welcome } = await joined()
  expect(welcome.subjects).toEqual([])
  addSubject(desk.dir, { id: "s1", name: "Physics", folder: join(desk.dir, "nowhere") })
  phone.say(opening("c1", { subject: "s1" }))
  phone.say(opening("c2", { subject: "s2" }))
  phone.say(sending("hi", crypto.randomUUID(), "c2"))
  await until(() => phone.heard.of("problem").length === 3)
  expect(phone.heard.of("problem")).toEqual([
    { type: "problem", chat: "c1", kind: "folder_gone" },
    { type: "problem", chat: "c2", kind: "folder_gone" },
    { type: "problem", chat: "c2", kind: "not_open" },
  ])
  expect(desk.lines()).toEqual([])
})

test("signed out means no more tries until the account changes", async () => {
  const token = "t"
  const dir = tempDir("host-")
  const { publicKey, secretKey } = nacl.box.keyPair()
  const key = (bytes: Uint8Array) => Buffer.from(bytes).toString("base64url")
  writeFileSync(join(dir, "account.json"), JSON.stringify({ token }))
  writeFileSync(join(dir, "host.json"), JSON.stringify({ publicKey: key(publicKey), secretKey: key(secretKey), phones: [{ device: "0".repeat(16), key: key(publicKey), name: "Pixel" }] }))
  const tries: number[] = []
  const codes = [4003, 4001, 1000]
  const relay = Bun.serve({
    port: 0,
    fetch: (request, server) => (server.upgrade(request) ? undefined : new Response("", { status: 400 })),
    websocket: { open: socket => (tries.push(Date.now()), socket.close(codes[tries.length - 1] ?? 1000)), message() {} },
  })
  const host = startHost({ dir, server: `http://localhost:${relay.port}`, command: recorder })
  try {
    for (const expected of [1, 2]) {
      await until(() => tries.length === expected)
      await Bun.sleep(1500)
      expect(tries).toHaveLength(expected)
      writeFileSync(join(dir, "account.json"), JSON.stringify({ token, at: expected }))
    }
    await until(() => tries.length >= 4)
  } finally {
    host.stop()
    relay.stop(true)
  }
}, 20_000)

test("only one host runs per data folder", async () => {
  const { desk } = await joined()
  const again = () => startHost({ dir: desk.dir, server: desk.address, command: recorder })
  expect(again).toThrow("another host has this data folder")
  desk.host.stop()
  again().stop()
})
