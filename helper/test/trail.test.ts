import { expect, test } from "bun:test"
import { chaptersOf, drawStars, nearest, nextLesson, placeStars } from "../../app/trail.mjs"

const lesson = (id: string, unit: string, more = {}) => ({ id, unit, ...more })
const lessons = [...Array(25)].map((_, at) => lesson(`l${at}`, `chapter ${Math.floor(at / 7)}`))
const box = { width: 400, height: 72, size: 8 }

test("chapters keep the order, and a lesson without one still shows", () => {
  expect(chaptersOf([lesson("a", "One"), lesson("b", "One"), lesson("c", "Two"), { id: "d" }]).map(({ name, lessons }) => [name, lessons.length])).toEqual([["One", 2], ["Two", 1], ["", 1]])
  expect(chaptersOf([])).toEqual([])
})

test("every star lands inside the strip, in order, and in the same place every time", () => {
  const points = placeStars("dc", lessons, box)
  expect(points).toHaveLength(25)
  for (const { x, y } of points) {
    expect(x).toBeGreaterThanOrEqual(8)
    expect(x).toBeLessThanOrEqual(392)
    expect(y).toBeGreaterThanOrEqual(8)
    expect(y).toBeLessThanOrEqual(64)
  }
  expect(points.map(({ x }) => x)).toEqual(points.map(({ x }) => x).sort((a, b) => a - b))
  expect(placeStars("dc", lessons, box)).toEqual(points)
  expect(placeStars("other", lessons, box)).not.toEqual(points)
  expect(placeStars("dc", lessons, { ...box, flipped: true })[0]!.x).toBeCloseTo(400 - points[0]!.x)
})

test("one lesson, no lessons and no room are fine", () => {
  expect(placeStars("dc", [lessons[0]], box)[0]!.x).toBeFinite()
  expect(placeStars("dc", [], box)).toEqual([])
  expect(placeStars("dc", lessons, { ...box, width: 10 })).toEqual([])
})

test("chapters aren't joined, and only two finished neighbours get a lit line", () => {
  const some = [lesson("a", "One", { done: true }), lesson("b", "One", { done: true }), lesson("c", "One"), lesson("d", "Two", { done: true })]
  const { lines, litLines, stars, litStars } = drawStars(placeStars("dc", some, box), 8)
  expect(litLines.match(/L/g)).toHaveLength(1)
  expect(lines.match(/L/g)).toHaveLength(1)
  expect(litStars.match(/z/g)).toHaveLength(3)
  expect(stars.match(/z/g)).toHaveLength(1)
})

test("the nearest star is found only within reach", () => {
  const points = placeStars("dc", lessons, box)
  expect(nearest(points, points[4]!.x + 1, points[4]!.y, 14)).toBe(points[4])
  expect(nearest(points, -100, -100, 14)).toBeNull()
})

test("next is the lesson you are in, then the one after your last, then any you skipped", () => {
  const at = (...marks: object[]) => nextLesson(marks.map((mark, i) => lesson(`l${i}`, "One", mark)))?.id
  expect(at({}, {}, {})).toBe("l0")
  expect(at({ done: true }, { begun: true }, {})).toBe("l1")
  expect(at({ done: true }, {}, { done: true }, {})).toBe("l3")
  expect(at({ done: true }, {}, { done: true })).toBe("l1")
  expect(at({ done: true })).toBeUndefined()
})
