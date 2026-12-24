import { expect, test } from "bun:test"
import { wholeSky } from "../../src/sky/camera"
import { chartOf, nearest } from "../../src/sky/chart"
import { groupsOf, litIn } from "../../src/sky/groups"
import { labelsOf, type Label } from "../../src/sky/labels"
import { card, sample, today } from "./sample"

const phone = { width: 412, height: 650 }
const chartFor = (subjects: number, lessons: number) => chartOf(groupsOf(sample(subjects, lessons), today, "Free study"), "chat-4")

const boxAt = ({ x, y, width, height, offset }: Label, scale: number) => ({ left: x * scale - width / 2, right: x * scale + width / 2, top: y * scale + offset, bottom: y * scale + offset + height })
const shownAt = (labels: Label[], scale: number) => labels.filter(label => label.from <= scale)

test("every earned star is drawn and can be tapped", () => {
  const groups = groupsOf(sample(4, 40), today, "Free study")
  const chart = chartOf(groups, "")
  expect(chart.stars.filter(({ star }) => !star.planned).length).toBe(litIn(groups))
  for (const { star, x, y } of chart.stars) expect(nearest(chart, x, y, 1)?.star?.id).toBe(star.id)
})

test("a tap finds the nearest star in reach and nothing further away", () => {
  const chart = chartFor(1, 2)
  const { star, x, y } = chart.stars[0]
  expect(nearest(chart, x + 1, y - 1, 20)?.star).toBe(star)
  expect(nearest(chart, -500, -500, 20)).toBeNull()
})

test("a star with a due card is dimmer and nothing moves when it is", () => {
  const all = sample(1, 3)
  const [first] = all.stars
  const before = chartOf(groupsOf(all, today, "Free study"), "")
  const after = chartOf(groupsOf({ ...all, cards: [card("k", first.chat!, first.skill, today)] }, today, "Free study"), "")
  const at = before.stars.findIndex(({ star }) => star.skill === first.skill)
  expect(after.stars[at].opacity).toBeCloseTo(before.stars[at].opacity * 0.45)
  expect(after.stars.map(({ x, y }) => [x, y])).toEqual(before.stars.map(({ x, y }) => [x, y]))
})

test("names never touch each other, at any zoom or text size", () => {
  for (const [subjects, lessons] of [[1, 2], [3, 12], [4, 30], [6, 60]]) {
    for (const fontScale of [1, 1.5]) {
      const labels = labelsOf(chartFor(subjects, lessons), fontScale)
      for (let scale = 0.2; scale < 4; scale *= 1.07) {
        const shown = shownAt(labels, scale).map(label => boxAt(label, scale))
        for (const [i, a] of shown.entries()) for (const b of shown.slice(i + 1)) {
          expect(a.left < b.right && b.left < a.right && a.top < b.bottom - 0.01 && b.top < a.bottom - 0.01).toBe(false)
        }
      }
    }
  }
})

test("subjects are named on the whole sky, and lessons once you zoom in", () => {
  for (const [subjects, lessons] of [[1, 2], [3, 12], [4, 30], [6, 60]]) {
    const chart = chartFor(subjects, lessons)
    const labels = labelsOf(chart, 1)
    const whole = wholeSky(chart.bounds, phone).scale
    expect(shownAt(labels, whole).filter(({ kind }) => kind === "subject").length).toBe(chart.subjects.length)
    expect(shownAt(labels, 2.2).filter(({ kind }) => kind === "lesson").length).toBeGreaterThanOrEqual(lessons * 0.65)
  }
})
