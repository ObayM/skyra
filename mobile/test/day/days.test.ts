import { expect, test } from "bun:test"
import { after, due, reviewedOn } from "../../../app/reviews.mjs"
import type { Card } from "../../src/data/records"
import { daysFor, dueByDay } from "../../src/day/days"
import { wordsIn } from "../../src/day/words"

const today = "2026-12-24"
let made = 0
const card = (due: string, more: Partial<Card> = {}) => ({ id: `c${made++}`, created: "2026-12-01", due, reviewed: "", ...more }) as Card
const cards = (count: number, due: string, more: Partial<Card> = {}) => Array.from({ length: count }, () => card(due, more))
const session = (all: Card[], limit: number, day: string) => Math.min(due(all, day).length, Math.max(0, limit - reviewedOn(all, day)))

test("every day says what a session would show that day", () => {
  const all = [...cards(3, "2026-12-20"), ...cards(2, today, { skipped: today }), ...cards(4, "2026-12-26"), ...cards(6, "2027-01-02", { reviewed: today }), card("2027-06-01")]
  for (const limit of [5, 8, 20, 9999]) {
    const counts = dueByDay(all, limit, today)
    expect(counts).toEqual(counts.map((_, day) => session(all, limit, after(today, day))))
  }
  expect(dueByDay(all, 20, today, 4)).toEqual([3, 5, 9, 9])
})

test("cards reviewed today use up today's limit, not tomorrow's", () => {
  const all = [...cards(15, today), ...cards(18, "2027-01-20", { reviewed: today })]
  expect(dueByDay(all, 20, today, 2)).toEqual([2, 15])
  expect(dueByDay(all, 10, today, 2)).toEqual([0, 10])
})

test("the phone gets sixty days in the interface language", () => {
  const { from, rtl, reminder, days } = JSON.parse(daysFor([card(today), card("2026-12-25")], 20, today, "ar"))
  expect([from, rtl, reminder, days.length]).toEqual([today, true, "تذكير يومي", 60])
  expect(days.slice(0, 2)).toEqual([
    { count: 1, text: "مراجعة واحدة مستحقة", label: "مراجعة مستحقة" },
    { count: 2, text: "مراجعتان مستحقتان", label: "مراجعتان مستحقتان" },
  ])
  expect(JSON.parse(daysFor([], 20, today, "en")).days[0]).toEqual({ count: 0, text: "No reviews due today", label: "No reviews due today" })
})

test("counts read right in both languages", () => {
  const { count } = wordsIn("ar")
  expect([3, 10, 11, 99, 100, 103].map(value => count("due", value))).toEqual(["3 مراجعات مستحقة", "10 مراجعات مستحقة", "11 مراجعة مستحقة", "99 مراجعة مستحقة", "100 مراجعة مستحقة", "103 مراجعات مستحقة"])
  expect([1, 12].map(value => wordsIn("en").count("due", value))).toEqual(["1 review due", "12 reviews due"])
  expect(wordsIn("en").time(18 * 60 + 5)).toMatch(/^6:05\sPM$/)
  expect(wordsIn("ar").time(18 * 60 + 5)).toContain("6:05")
})
