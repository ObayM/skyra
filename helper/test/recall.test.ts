import { expect, test } from "bun:test"
import { backNote, heldStars, recallNote, recallPicks } from "../../app/recall.mjs"

const now = new Date("2026-12-25T12:00:00")
const star = (skill: string, chat: string, day: number, more = {}) => ({ skill, chat, at: new Date(2026, 11, day, 10).toISOString(), ...more })
const skills = (stars: { skill: string }[]) => stars.map(({ skill }) => skill)

test("recall asks the newest concept, then the oldest of other lessons", () => {
  const stars = [star("A1", "a", 10), star("A2", "a", 10), star("B1", "b", 12), star("C1", "c", 20), star("C2", "c", 21)]
  expect(skills(recallPicks(stars, now))).toEqual(["C2", "A1", "B1"])
  expect(skills(recallPicks(stars.slice(0, 2), now))).toEqual(["A2", "A1"])
})

test("recall leaves out today's stars, held ones and a concept it already picked", () => {
  const stars = [star("Old", "a", 10, { held: "x" }), star("Ohm's law", "a", 11), star("ohm's  Law", "b", 12), star("New", "c", 25)]
  expect(skills(recallPicks(stars, now))).toEqual(["ohm's  Law"])
  expect(recallPicks([], now)).toEqual([])
})

test("the note names each concept with its lesson, only from the lessons given", () => {
  const stars = [star("Ohm's law", "a", 10), star("Moles", "z", 11), { skill: "Old one", sky: "free:b", at: star("", "", 9).at }]
  expect(recallNote(stars, [{ id: "a", title: "Circuits" }, { id: "b", title: "Basics" }], now)).toBe('\n\n<recall>\n"Ohm\'s law", from the lesson "Circuits"\n"Old one", from the lesson "Basics"\n</recall>')
  expect(recallNote(stars, [], now)).toBe("")
})

test("a star is held once, on a later day, in its own subject", () => {
  const stars = [star("Ohm's law", "a", 10), star("ohm's law", "z", 10), star("Ohm's law", "b", 25), star("Ohm's law", "c", 9, { held: "x" })]
  expect(heldStars(stars, "Ohm's Law", ["a", "b", "c"], now)).toEqual([{ ...stars[0], held: now.toISOString() }])
})

test("a chat left for a few hours says how long, a short pause says nothing", () => {
  const ago = (hours: number) => new Date(now.getTime() - hours * 3_600_000).toISOString()
  expect(backNote(ago(11.4), now)).toBe("<back_after>11 hours</back_after>")
  expect(backNote(ago(2), now)).toBe("")
  expect(backNote("", now)).toBe("")
})
