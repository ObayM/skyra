import { expect, test } from "bun:test"
import { all, daysUntil, decksOf, free, inside, listed, nextReviews, prepareSearch } from "../../src/cards/lists"
import type { Card } from "../../src/data/records"

const today = "2026-12-24"
const subjects = [{ id: "s1", name: "Physics" }, { id: "s2", name: "رياضيات" }, { id: "s3", name: "Empty" }]
const card = (id: string, more: Partial<Card> = {}) =>
  ({ id, front: id, back: "", created: `2026-12-01T00:00:0${id.length}Z`, due: today, last: "2026-12-20", lapses: 0, reps: 0, reviewed: "", ...more }) as Card
const ids = (cards: Card[]) => cards.map(({ id }) => id)

test("each subject with cards is a deck, and the rest is free study", () => {
  const cards = [card("a", { subject: "s1" }), card("b", { subject: "s1", due: "2026-12-30" }), card("c", { subject: "gone" }), card("d"), card("e", { subject: "s2", skipped: today })]
  expect(decksOf(cards, subjects, today)).toEqual([
    { id: "s1", name: "Physics", due: 1, total: 2 },
    { id: "s2", name: "رياضيات", due: 0, total: 1 },
    { id: "free", due: 2, total: 2 },
  ])
  expect(ids(inside(cards, subjects, "s1"))).toEqual(["a", "b"])
  expect(ids(inside(cards, subjects, free))).toEqual(["c", "d"])
  expect(inside(cards, subjects, all)).toBe(cards)
})

test("reviews stop at what is left of the daily limit, then come in batches", () => {
  const cards = ["a", "b", "c", "d"].map(id => card(id))
  expect(nextReviews(cards, cards, today, 3)).toEqual(["a", "b", "c"])
  expect(nextReviews(cards, cards.slice(2), today, 3)).toEqual(["c", "d"])
  const reviewed = card("r", { due: "2026-12-28", reviewed: today })
  expect(nextReviews([...cards, reviewed], cards, today, 3)).toEqual(["a", "b"])
  expect(nextReviews([...cards, reviewed], cards, today, 1)).toEqual(["a"])
  expect(nextReviews([reviewed], [reviewed], today, 3)).toEqual([])
})

test("search reads past tashkeel, alef and hamza forms, and formulas", () => {
  const cards = [
    card("newton", { front: "ما قانونُ نيوتن الأوّل؟" }),
    card("half", { front: "What is $\\frac{1}{2}$ of $x^2$?" }),
    card("angle", { back: "$\\theta \\le 90$", concept: "Critical angle" }),
  ]
  const found = (text: string) => ids(listed(cards, text, "due"))
  expect(found("الاول")).toEqual(["newton"])
  expect(found("قانون")).toEqual(["newton"])
  expect(found("1/2")).toEqual(["half"])
  expect(found("x²")).toEqual(["half"])
  expect(found("١/٢")).toEqual(["half"])
  expect(found("θ")).toEqual(["angle"])
  expect(found("theta")).toEqual(["angle"])
  expect(found("CRITICAL")).toEqual(["angle"])
  expect(found("nothing")).toEqual([])
  expect(found("  ")).toHaveLength(3)
})

test("cards sort by due, newest and most missed without moving the store's list", () => {
  const cards = [card("a", { due: "2026-12-30", lapses: 1 }), card("bb", { due: "2026-12-25", lapses: 4 }), card("ccc", { due: "2026-12-26" })]
  expect(ids(listed(cards, "", "due"))).toEqual(["bb", "ccc", "a"])
  expect(ids(listed(cards, "", "newest"))).toEqual(["ccc", "bb", "a"])
  expect(ids(listed(cards, "", "missed"))).toEqual(["bb", "a", "ccc"])
  expect(ids(cards)).toEqual(["a", "bb", "ccc"])
})

test("a skipped card comes back tomorrow", () => {
  expect(daysUntil(card("a", { due: "2026-12-20" }), today)).toBe(0)
  expect(daysUntil(card("a", { due: "2026-12-20", skipped: today }), today)).toBe(1)
  expect(daysUntil(card("a", { due: "2026-12-29" }), today)).toBe(5)
})

test("search is prepared a few cards at a time, and stops when the list goes away", () => {
  const cards = Array.from({ length: 60 }, (_, at) => card(`c${at}`))
  const waiting: (() => void)[] = []
  const later = (work: () => void) => waiting.push(work)
  prepareSearch(cards, later)
  let turns = 0
  for (let work = waiting.shift(); work; work = waiting.shift(), turns++) work()
  expect(turns).toBe(3)
  const stop = prepareSearch(cards, later)
  waiting.shift()!()
  stop()
  waiting.shift()!()
  expect(waiting).toEqual([])
})

test("2,000 prepared cards search quickly", () => {
  const cards = Array.from({ length: 2000 }, (_, at) => card(`c${at}`, { front: `سؤال رقم ${at} عن $x^{${at}} + \\frac{${at}}{2}$`, back: "الإجابة هي $\\sqrt{2}$ ".repeat(4), due: `2026-12-${10 + (at % 20)}` }))
  prepareSearch(cards, work => work())
  const started = performance.now()
  expect(listed(cards, "رقم 1999", "due")).toHaveLength(1)
  expect(performance.now() - started).toBeLessThan(50)
})
