import { afterEach, expect, test } from "bun:test"
import { sha1 } from "../../src/data/sha1"
import { cleanUp, openHome, records, until } from "./home"
import { lastOf, quiet } from "./pair"

afterEach(cleanUp)

test("a new lesson first asks about earlier ones, and a star is held only when the first try is right", async () => {
  const home = await openHome({ speed: 40 })
  const old = "2026-12-01T10:00:00.000Z"
  const star = (skill: string) => ({ kind: "star", id: sha1(`old\n${skill.toLowerCase()}`).slice(0, 20), at: Date.now(), data: { skill, chat: "old", sky: "old", subject: "", at: old } })
  await home.post({
    since: 0,
    changes: [
      { kind: "subject", id: "s1", at: Date.now(), data: { name: "Physics", created: old, lessons: [{ id: "l1", title: "Orbits", file: "a.pdf", from: 1, to: 2 }] } },
      { kind: "chat", id: "old", at: Date.now(), data: { title: "Circuits", subject: "s1", created: old, updated: old } },
      { kind: "message", id: "m1", at: Date.now(), data: { chat: "old", message: { role: "learner", text: "hi", pos: 1 } } },
      star("Ohm's law"),
      star("Current"),
    ],
  })
  home.wake()
  const phone = await home.phone()
  await until("the computer", () => phone.link.state.phase === "ready")
  const chat = phone.live.startLesson("s1", "l1")!
  await quiet(chat)
  expect(phone.said()[0]).toContain('</lesson_start>\n\n<recall>\n"')
  const skillOf = () => (lastOf(chat, "exercise").pose as any).exercise.skill
  const first = skillOf()
  expect(lastOf(chat, "exercise").pose).toMatchObject({ recall: true })
  chat.answer(lastOf(chat, "exercise").id, "The one from the lesson")
  await quiet(chat)
  expect(phone.said().at(-1)).toBe(`<exercise_result>${JSON.stringify({ skill: first, result: "right", answers: ["The one from the lesson"], hints_seen: 0, recall: true })}</exercise_result>`)
  const missed = skillOf()
  expect([first, missed].sort()).toEqual(["Current", "Ohm's law"])
  chat.answer(lastOf(chat, "exercise").id, "Something else")
  if (!(lastOf(chat, "exercise").progress as any).outcome) chat.answer(lastOf(chat, "exercise").id, "The one from the lesson")
  await quiet(chat)
  expect(phone.store.stars().filter(({ held }) => held).map(({ skill }) => skill)).toEqual([first])
  expect(chat.view().plan).toBeTruthy()
  await phone.sync.now()
  const stars = (await records(home)).of("star").map(({ data }) => data)
  expect(stars.filter(({ chat }) => chat === "old")).toHaveLength(2)
  const { held, ...kept } = stars.find(({ skill }) => skill === first)!
  expect(held).toBeTruthy()
  expect(kept).toEqual({ skill: first, chat: "old", sky: "old", subject: "", at: old })
}, 40_000)

test("a chat left for hours says so once, on the next message", async () => {
  const home = await openHome({ speed: 40 })
  const left = new Date(Date.now() - 11 * 3_600_000).toISOString()
  await home.post({
    since: 0,
    changes: [
      { kind: "chat", id: "old", at: Date.now(), data: { title: "Circuits", subject: "", created: left, updated: left, language: "en" } },
      { kind: "message", id: "m1", at: Date.now(), data: { chat: "old", message: { role: "learner", text: "hi", pos: 1 } } },
    ],
  })
  home.wake()
  const phone = await home.phone()
  await until("the computer", () => phone.link.state.phase === "ready")
  const chat = phone.live.open("old")
  chat.send("and then?")
  await quiet(chat)
  expect(phone.said().at(-1)).toMatch(/<back_after>11 hours<\/back_after>\n\nand then\?$/)
  chat.send("go on")
  await quiet(chat)
  expect(phone.said().at(-1)).not.toContain("<back_after>")
}, 40_000)
