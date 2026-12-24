import { expect, test } from "bun:test"
import { groupsOf, litIn, starsIn, type Records } from "../../src/sky/groups"
import { skyWordsIn, statusOf } from "../../src/sky/words"
import { card, sample, today } from "./sample"

const plan = (...names: string[]) => ({ concepts: names.map(name => (name.startsWith("-") ? { name: name.slice(1), dropped: true } : { name })) })
const records = (more: Partial<Records>): Records => ({ chats: [], stars: [], subjects: [{ id: "s1", name: "Physics", created: "2026-01-01" }], cards: [], ...more })
const lesson = (id: string, more = {}) => ({ id, title: id, subject: "s1", created: "2026-02-01", updated: "2026-02-01", ...more })

test("a planned lesson shows what is learned, what is left, and what was learned on the side", () => {
  const [physics] = groupsOf(records({
    chats: [lesson("a", { plan: plan("Force", "-Friction", "Work") })],
    stars: [{ skill: " force ", chat: "a" }, { skill: "Friction", chat: "a" }, { skill: "Torque", sky: "a" }],
  }), today, "Free study")
  expect(physics.lessons[0].stars.map(star => [star.skill, star.planned, star.dropped])).toEqual([["Force", false, false], ["Friction", false, true], ["Work", true, false]])
  expect(physics.lessons[0].extras.map(star => star.skill)).toEqual(["Friction", "Torque"])
  expect(starsIn(physics.lessons[0]).map(star => star.skill)).toEqual(["Force", "Work", "Friction", "Torque"])
  expect(litIn([physics])).toBe(3)
})

test("lessons run in the order started, archived ones stay only with stars, and unknown subjects are free study", () => {
  const groups = groupsOf(records({
    chats: [lesson("late", { created: "2026-03-01" }), lesson("early"), lesson("kept", { archived: true, created: "2026-04-01" }), lesson("gone", { archived: true }), lesson("free", { subject: "removed" })],
    stars: [{ skill: "x", sky: "free:kept" }],
  }), today, "Free study")
  expect(groups.map(group => [group.name, group.lessons.map(each => each.id)])).toEqual([["Physics", ["early", "late", "kept"]], ["Free study", ["free"]]])
})

test("a star is due when one of its cards is, and otherwise says when the first one comes back", () => {
  const stars = ["one", "two", "three", "four"].map(skill => ({ skill, chat: "a" }))
  const cards = [
    card("k1", "a", "One", "2026-12-24"), card("k2", "a", "one", "2026-12-20"), card("k3", "a", "one", "2027-01-20"),
    card("k4", "a", "two", "2026-12-29"), card("k5", "a", "two", "2027-02-20"),
    card("k6", "a", "three", "2026-12-23", { skipped: today }),
    card("k7", "b", "four", "2026-12-23"),
  ]
  const [{ lessons: [{ stars: shown }] }] = groupsOf(records({ chats: [lesson("a")], stars, cards }), today, "Free study")
  expect(shown.map(star => [star.due, star.back])).toEqual([[["k1", "k2"], 0], [[], 5], [[], 1], [[], null]])
  expect(shown.map(star => statusOf(star, skyWordsIn("en")))).toEqual(["Due for review today", "Comes back in 5 days", "Comes back tomorrow", "No review cards yet"])
  expect(shown.map(star => statusOf(star, skyWordsIn("ar")))[1]).toBe("تعود بعد 5 أيام")
})

test("every earned star is counted once", () => {
  const all = sample(4, 40)
  expect(litIn(groupsOf(all, today, "Free study"))).toBe(all.stars.length)
})
