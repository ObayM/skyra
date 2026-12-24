import { expect, test } from "bun:test"
import { checked } from "../src/asks.ts"
import { hostEnd, phoneEnd, type About, type PhoneMessage } from "../src/wire.ts"
import nacl from "../vendor/nacl.js"
import { opening, sending } from "./fakes/phone.ts"

const about = { name: "desk", agents: {}, subjects: ["s1"] } as unknown as About

function ends() {
  const phone = nacl.box.keyPair()
  const host = nacl.box.keyPair()
  const open = () => ({ phone: phoneEnd(nacl, host.publicKey, phone.secretKey), host: hostEnd(nacl, phone.publicKey, host.secretKey, () => about) })
  return { ...open(), open }
}

const answerTo = (host: ReturnType<typeof hostEnd>, hello: string) => (host.open(hello) as { answer: string }).answer
const stop: PhoneMessage = { type: "stop", chat: "c1" }

test("after a hello both sides read each other", () => {
  const { phone, host } = ends()
  expect(phone.seal(stop)).toBeNull()
  expect(phone.open(answerTo(host, phone.hello()))).toEqual({ type: "welcome", ...about })
  expect(host.seal({ type: "took", id: "early" })).toBeNull()
  expect(host.open(phone.seal(stop)!)).toEqual({ message: stop, fresh: true })
  expect(host.open(phone.seal({ ...stop, chat: "فيزياء" })!)).toEqual({ message: { ...stop, chat: "فيزياء" }, fresh: false })
  expect(phone.open(host.seal({ type: "took", id: "1" })!)).toEqual({ type: "took", id: "1" })
})

test("a frame counts once, in order and only from the other side", () => {
  const { phone, host } = ends()
  const hello = phone.hello()
  const welcome = answerTo(host, hello)
  phone.open(welcome)
  const [first, second] = [phone.seal(stop)!, phone.seal(stop)!]
  expect(host.open(second)).not.toBeNull()
  for (const body of [second, first, hello, welcome]) expect(host.open(body)).toBeNull()
  const took = host.seal({ type: "took", id: "1" })!
  expect(host.open(took)).toBeNull()
  expect(phone.open(second)).toBeNull()
  expect(phone.open(took)).not.toBeNull()
  for (const body of [took, welcome]) expect(phone.open(body)).toBeNull()
})

test("an old hello played back doesn't cut the live link", () => {
  const { phone, host } = ends()
  const old = phone.hello()
  host.open(old)
  phone.open(answerTo(host, phone.hello()))
  host.open(phone.seal(stop)!)
  const answer = answerTo(host, old)
  expect(phone.open(answer)).toBeNull()
  expect(host.open(phone.seal(stop)!)).toEqual({ message: stop, fresh: false })
})

test("frames of an earlier link are dropped", () => {
  const { phone, host } = ends()
  phone.open(answerTo(host, phone.hello()))
  const old = phone.seal(stop)!
  host.open(old)
  phone.open(answerTo(host, phone.hello()))
  expect(host.open(phone.seal(stop)!)).toMatchObject({ fresh: true })
  expect(host.open(old)).toBeNull()
})

test("changed, foreign and broken bodies don't open", () => {
  const { phone, host } = ends()
  const hello = phone.hello()
  const bytes = Buffer.from(hello, "base64")
  bytes[40] ^= 1
  for (const body of [bytes.toString("base64"), ends().phone.hello(), "", "AAAA", "not base64!"]) expect(host.open(body)).toBeNull()
})

const fine: Record<string, PhoneMessage> = {
  open: opening("c1", { subject: "s1", resume: "abc-1", plan: { title: "Waves", concepts: [{ name: "Period", earned: true }] }, exam: { difficulty: "hard", scope: "all", count: 3, marks: [{ number: 1, result: "right", concept: "Limits" }], finished: false }, mathly: true, bound: { kind: "lesson", key: "slope-1", course: "c-alg", title: "Slope" } }),
  send: sending("hi"),
  photo: { ...sending("look"), photo: { data: "/9j/AAAA", working: true } },
  steer: { type: "steer", chat: "c1", id: "12345678", text: "wait" },
  stop,
  plan: { type: "plan", chat: "c1", plan: { title: "Waves", concepts: [] } },
  close: { type: "close", chat: "c1" },
  title: { type: "title", chat: "c1", text: "waves", provider: "codex", model: "", effort: "" },
  ack: { type: "ack", chat: "c1", seq: 4 },
  resume: { type: "resume", chats: [{ chat: "c1", after: 0 }] },
  picture: { type: "picture", id: "12345678", src: "/figures/ab12.png" },
}

test("good messages come out as they went in, without anything extra", () => {
  for (const message of Object.values(fine)) {
    expect(checked(message)).toEqual(message)
    expect(checked({ ...message, cwd: "/etc", tools: ["Bash"], env: {} })).toEqual(message)
  }
})

test("a bad type in any field refuses the whole message", () => {
  const optional = ["resume", "plan", "exam", "mathly", "bound"]
  for (const [type, message] of Object.entries(fine))
    for (const field of Object.keys(message)) {
      for (const bad of [7.5, -1, [], {}, [null], { length: 1 }, "\0", "../../etc", true, null, undefined]) {
        const given = { ...message, [field]: bad }
        const allowed = (field === "text" && typeof bad === "string") || (["guess", "mathly"].includes(field) && bad === true) || (type === "open" && optional.includes(field) && !bad) || (field === "photo" && !bad) || (field === "chats" && Array.isArray(bad) && !bad.length)
        if (!allowed && checked(given) !== null) throw new Error(`${type}.${field} took ${JSON.stringify(bad)}`)
      }
    }
})

test("anything that isn't a known message is refused", () => {
  for (const message of [null, 1, "open", [], {}, { type: "signin" }, { type: "phone", op: "pair" }, { type: "check_pad", chat: "c1" }, { type: "constructor" }, { type: "__proto__" }]) expect(checked(message)).toBeNull()
  const plan = { title: "x", concepts: [{ name: 1 }] }
  for (const message of [{ ...fine.plan, plan }, { ...fine.open, plan }, { ...fine.open, model: "--danger" }, { ...fine.open, resume: "../x" }, { ...fine.open, exam: { difficulty: "hard" } }, { ...fine.open, bound: { kind: "lesson", title: "Slope" } }, { ...fine.open, bound: { kind: "secret", key: "k", title: "S" } }, { ...fine.send, text: "x".repeat(400_001) }, { ...fine.send, photo: { data: "iVBORw0KGgo=", working: true } }, { ...fine.send, photo: { data: "/9j/AAAA" } }]) expect(checked(message)).toBeNull()
})
