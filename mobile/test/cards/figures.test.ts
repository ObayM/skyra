import { expect, test } from "bun:test"
import { dayAt, figuresOf } from "../../src/cards/figures"
import type { Answer, Card } from "../../src/data/records"

const today = "2026-12-24"
const subjects = [{ id: "s1", name: "Physics" }]
const card = (id: string, more: Partial<Card>) => ({ id, due: today, lapses: 0, ...more }) as Card
const answers = (id: string, count: number, missed: number) =>
  Array.from({ length: count }, (_, at) => ({ id: `${id}${at}`, card: id, day: `2026-12-${String(at + 1).padStart(2, "0")}`, grade: at < missed ? 1 : 3 }) as Answer)

test("the forecast counts what is late today and leaves out what is far", () => {
  const cards = [card("a", { due: "2026-12-01" }), card("b", {}), card("c", { due: "2026-12-26" }), card("d", { due: "2027-03-01" })]
  const { days, most, returning } = figuresOf(cards, [], subjects, today)
  expect(days).toHaveLength(30)
  expect(days.slice(0, 3)).toEqual([2, 0, 1])
  expect([most, returning]).toEqual([2, 3])
})

test("a deck shows its share only after 20 answers", () => {
  const cards = [card("a", { subject: "s1", lapses: 5 }), card("b", { lapses: 1 })]
  const { recall, decks, missed } = figuresOf(cards, [...answers("a", 20, 5), ...answers("b", 19, 0)], subjects, today)
  expect(recall.count).toBe(39)
  expect(decks).toEqual([{ id: "s1", name: "Physics", count: 20, share: 0.75 }])
  expect(missed.map(({ id }) => id)).toEqual(["a", "b"])
})

test("a finger on the chart finds its day in both directions", () => {
  expect([0, 299, 400, -5].map(x => dayAt(x, 300, false))).toEqual([0, 29, 29, 0])
  expect([0, 299].map(x => dayAt(x, 300, true))).toEqual([29, 0])
})
