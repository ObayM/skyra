import { expect, test } from "bun:test"
import { review } from "../../app/fsrs.mjs"
import { adopted, answered, begin, choices, current, dropped, due, face, folded, forecast, made, mostMissed, recall, repeating, replayed, reviewedOn, undone } from "../../app/reviews.mjs"
import expected from "./fixtures/fsrs.json"

const today = "2026-12-24"
const old = {
  id: "a", subject: "chem", chat: "c1", concept: "x", front: "Why?", back: "Because.", created: "2026-12-21T05:13:25.132Z",
  last: "2026-12-23", reviewed: "2026-12-23", due: "2026-12-24", stability: 0.6, difficulty: 7.4, reps: 1, lapses: 1,
}
const answer = (fields: object) => ({ id: "1", card: "a", at: "2026-12-24T09:00:00.000Z", day: today, grade: 3, days: 4, ...fields })

test("the four grades follow py-fsrs", () => {
  for (const steps of expected as [number, number, number, number][][]) {
    let memory = { stability: 2.3065, difficulty: 2.118103970459015 }
    for (const [days, grade, stability, difficulty] of steps) {
      memory = review(memory, days, grade)
      expect(memory.stability / stability).toBeCloseTo(1, 4)
      expect(memory.difficulty).toBeCloseTo(difficulty, 4)
    }
  }
})

test("a new card first comes back in two days", () => {
  const card = made({ front: "Q", back: "A" }, "n", new Date(2026, 11, 24, 10))
  expect(card.due).toBe("2026-12-26")
  expect(replayed(card, [])).toMatchObject({ due: "2026-12-26", reps: 0 })
})

test("cards saved before the log keep their schedule", () => {
  expect(replayed(adopted(old), [])).toMatchObject(old)
  const card = adopted({ ...old, reviewed: undefined, last: "2026-12-21", reps: 0 })
  expect(replayed(card, []).due).toBe("2026-12-24")
})

test("the date saved is the one on the button", () => {
  const card = adopted(old)
  const days = choices(card, today)
  expect(days[0]).toBe(1)
  expect(days[2]).toBeGreaterThan(days[1])
  expect(days[3]).toBeGreaterThan(days[2])
  expect(replayed(card, [answer({ grade: 4, days: 9 })])).toMatchObject({ due: "2027-01-02", last: today, reviewed: today, reps: 2, lapses: 1 })
})

test("only the first answer of a day counts, in any order of arrival", () => {
  const card = adopted(old)
  const first = answer({ grade: 1, days: 1 })
  const second = answer({ id: "2", at: "2026-12-24T12:00:00.000Z", grade: 4, days: 20 })
  const repeat = answer({ id: "3", at: "2026-12-24T08:00:00.000Z", grade: 4, days: 30, repeat: true })
  const once = replayed(card, [first])
  expect(once).toMatchObject({ due: "2026-12-25", lapses: 2 })
  expect(replayed(card, [second, repeat, first])).toEqual(once)
})

test("due cards come oldest first and skip what was skipped today", () => {
  const cards = [{ ...old, id: "b", due: "2026-12-23" }, old, { ...old, id: "c", due: "2026-12-25" }, { ...old, id: "d", skipped: today }]
  expect(due(cards, today).map(card => card.id)).toEqual(["b", "a"])
  expect(due(cards, "2026-12-25").map(card => card.id)).toEqual(["b", "a", "d", "c"])
  expect(reviewedOn(cards, "2026-12-23")).toBe(4)
})

test("a missed card returns at the end until it is right", () => {
  let session = begin(["a", "b"])
  session = answered(session, 1, {})
  expect(current(session)).toBe("b")
  session = answered(session, 3, {})
  expect([current(session), repeating(session)]).toEqual(["a", true])
  session = answered(session, 1, {})
  expect(current(session)).toBe("a")
  session = answered(session, 3, {})
  expect([current(session), session.firstTime]).toEqual(["", 1])
})

test("undo walks back through answers, skips and deletes", () => {
  const start = begin(["a", "b", "c"])
  const one = answered(start, 1, { answer: "1" })
  const two = dropped(one, { deleted: "b" })
  const three = answered(two, 3, { answer: "2" })
  expect(three.past.map(step => Object.values(step.effect)[0])).toEqual(["1", "b", "2"])
  expect(undone(three)).toEqual(two)
  expect(undone(undone(three))).toEqual(one)
  expect(undone(undone(undone(three)))).toEqual(start)
})

test("a card's versions rotate with its reviews", () => {
  const card = { ...old, versions: [{ front: "2", back: "2" }, { front: "3", back: "3" }] }
  expect([0, 1, 2, 3].map(reps => face({ ...card, reps }).front)).toEqual(["Why?", "2", "3", "Why?"])
})

test("stats count overdue cards today and only first answers", () => {
  const cards = [{ ...old, due: "2026-12-20" }, { ...old, id: "b", due: "2026-12-26", lapses: 3 }, { ...old, id: "c", skipped: today, lapses: 0 }]
  expect(forecast(cards, today, 4)).toEqual([1, 1, 1, 0])
  expect(mostMissed(cards, 5).map(card => card.id)).toEqual(["b", "a"])
  const answers = [answer({ grade: 1 }), answer({ id: "2", repeat: true }), answer({ id: "3", card: "b" }), answer({ id: "4", card: "b", day: "2026-11-01" })]
  expect(recall(answers, today, 30)).toEqual({ count: 2, share: 0.5 })
})

test("search ignores tashkeel, hamza forms and math markup", () => {
  expect(folded("الأنيون يُطرَد")).toBe(folded("الانيون يطرد"))
  expect(folded("ليه $\\mathrm{Na_2CO_3}$؟")).toContain("na2co3")
})
