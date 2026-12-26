import { expect, test } from "bun:test"
import type { Chat, Star } from "../src/data/records"
import { partsLeft, pathOf, trailOf, unitsOf } from "../src/subject/progress"

const parts = ["a", "b", "c", "d"].map((id, at) => ({ id, title: id.toUpperCase(), unit: at < 2 ? "One" : "Two" }))
const plan = (...names: string[]) => ({ title: "", concepts: names.map(name => ({ name })) })
const chat = (id: string, lesson: string | undefined, updated: string, more = {}): Chat => ({ id, lesson, updated, subject: "s", ...more })
const star = (chat: string, skill: string): Star => ({ chat, skill })

test("a course knows what is done, what is under way and what comes next", () => {
  const chats = [
    chat("1", "a", "2026-12-01", { plan: plan("Slope", "Rise") }),
    chat("2", "b", "2026-12-03", { plan: plan("Run", "Tilt") }),
    chat("3", "c", "2026-12-02", { plan: plan("Curve") }),
    chat("4", undefined, "2026-12-04"),
    chat("5", undefined, "2026-12-04", { archived: true }),
    { ...chat("6", "d", "2026-12-05"), subject: "other" },
  ]
  const stars = [star("1", "slope"), star("1", "Rise"), star("2", "Run"), { skill: "Loose", sky: "free:4" }]
  const path = pathOf("s", parts, { chats, stars })
  expect(path.rows.map(({ lit, total, done }) => [lit, total, done])).toEqual([[2, 2, true], [1, 2, false], [0, 1, false], [0, 0, false]])
  expect(path.next!.id).toBe("b")
  expect([path.done, path.stars]).toEqual([1, 4])
  expect(path.others.map(({ id }) => id)).toEqual(["4"])
  expect(unitsOf(path.rows).map(({ title, data }) => [title, data.length])).toEqual([["One", 2], ["Two", 2]])
  expect(pathOf("s", parts, { chats: [], stars: [] }).next!.id).toBe("a")
  expect(pathOf("s", [], { chats, stars }).next).toBe(null)
  const joined = pathOf("s", parts, { chats: [], stars: [], finished: { a: { at: "2026-10-14", missed: 6 } } })
  expect([joined.done, joined.next!.id]).toEqual([1, "b"])
})

test("a course goes on from the last lesson touched, and a page of books from what was left half done", () => {
  const finished = { a: { at: "2026-10-14", missed: 0 }, c: { at: "2026-10-15", missed: 2 } }
  const chats = [chat("2", "b", "2026-12-03", { plan: plan("Run") })]
  const course = pathOf("s", parts, { chats, stars: [], finished, course: true })
  expect(course.next!.id).toBe("d")
  expect(pathOf("s", parts, { chats, stars: [], finished }).next!.id).toBe("b")
  expect(trailOf(course.rows).map(({ done, begun }) => [done, begun])).toEqual([[true, false], [false, true], [true, false], [false, false]])
})

test("a course not added yet has no chats of its own, and finished lessons are not offered again", () => {
  const free = [{ ...chat("1", "a", "2026-12-01"), subject: "" }, { ...chat("2", undefined, "2026-12-02"), subject: "" }]
  const preview = pathOf("", parts, { chats: free, stars: [], course: true })
  expect([preview.others.length, preview.rows.filter(({ chat }) => chat).length, preview.next!.id]).toEqual([0, 0, "a"])
  const left = partsLeft(parts, "s", { chats: [chat("3", "b", "2026-12-03", { plan: plan("Run") })], finished: { a: { at: "2026-10-14", missed: 0 } } })
  expect(left.map(({ id }) => id)).toEqual(["c", "d"])
})
