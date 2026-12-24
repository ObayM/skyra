import { expect, test } from "bun:test"
import { Outbox } from "../src/outbox.ts"
import type { AgentEvent, HostMessage } from "../src/wire.ts"

const words = (length: number): AgentEvent => ({ type: "language", language: "x".repeat(length) })
const mega = 1024 * 1024

function box(replying = false) {
  const told: HostMessage[] = []
  const outbox = new Outbox(message => void told.push(message), () => replying)
  const events = () => told.filter(message => message.type === "event")
  return { outbox, told, events }
}

test("text that comes close together is one event, in its place", async () => {
  const { outbox, events } = box()
  outbox.resume([])
  for (const delta of ["a", "b", "c"]) outbox.say("c1", { type: "text", delta })
  outbox.say("c1", { type: "drawing" })
  outbox.say("c1", { type: "text", delta: "d" })
  expect(events()).toHaveLength(2)
  await Bun.sleep(120)
  expect(events().map(({ event }) => event)).toEqual([{ type: "text", delta: "abc" }, { type: "drawing" }, { type: "text", delta: "d" }])
})

test("what wasn't acked comes again, what was acked doesn't", () => {
  const { outbox, told, events } = box()
  for (const length of [1, 2, 3]) outbox.say("c1", words(length))
  expect(told).toEqual([])
  outbox.resume([])
  const [first] = events()
  outbox.ack("c1", first.seq)
  outbox.pause()
  outbox.say("c1", words(4))
  told.length = 0
  outbox.resume([{ chat: "c1", after: first.seq }])
  expect(events().map(({ seq }) => seq - first.seq)).toEqual([1, 2, 3])
  expect(told).toHaveLength(3)
})

test("unacked events are sent only so far", () => {
  const { outbox, events } = box()
  outbox.resume([])
  for (let count = 0; count < 6; count++) outbox.say("c1", words(mega))
  expect(events()).toHaveLength(3)
  outbox.ack("c1", events()[1].seq)
  expect(events()).toHaveLength(5)
})

test("past 20 MB the oldest reply is lost up to its end", () => {
  const { outbox, told, events } = box(true)
  outbox.say("c1", words(mega))
  for (let count = 0; count < 19; count++) outbox.say("c2", words(mega))
  outbox.say("c1", words(5))
  outbox.say("c1", { type: "done", session: "s" })
  outbox.resume([{ chat: "c1", after: 0 }])
  expect(told[0]).toEqual({ type: "lost", chat: "c1" })
  outbox.ack("c2", Number.MAX_SAFE_INTEGER)
  expect(events().filter(({ chat }) => chat === "c1").map(({ event }) => event)).toEqual([{ type: "done", session: "s" }])
})

test("a reply that hasn't said anything yet isn't lost", () => {
  const { outbox, told } = box(true)
  outbox.begin("c1")
  outbox.resume([{ chat: "c1", after: 0 }])
  expect(told).toEqual([])
})

test("an unknown chat is lost and its next events count on from there", () => {
  const { outbox, told, events } = box()
  const after = Date.now() + 1e9
  outbox.resume([{ chat: "c1", after }])
  expect(told).toEqual([{ type: "lost", chat: "c1" }])
  outbox.say("c1", { type: "drawing" })
  expect(events()[0].seq).toBeGreaterThan(after)
})
