import { expect, test } from "bun:test"
import { cutOf, dragged, fitted, grabbed, shrunk } from "../../src/photo/frame"

const page = { width: 2250, height: 3000 }
const shown = fitted(page, { width: 360, height: 600 })
const none = { left: false, top: false, right: false, bottom: false }

test("a page fits the room and an untouched frame keeps all of it", () => {
  expect(shown).toEqual({ x: 0, y: 60, width: 360, height: 480 })
  expect(cutOf(shown, shown, page)).toEqual({ originX: 0, originY: 0, ...page })
})

test("a corner moves two sides, an edge one, and the middle the whole frame", () => {
  const corner = grabbed(shown, 355, 70)
  expect(corner).toEqual({ ...none, top: true, right: true })
  const smaller = dragged(shown, corner, -60, 120, shown)
  expect(smaller).toEqual({ x: 0, y: 180, width: 300, height: 360 })
  expect(grabbed(smaller, 150, 530)).toEqual({ ...none, bottom: true })
  expect(grabbed(smaller, 150, 350)).toEqual(none)
  expect(dragged(smaller, none, 999, -40, shown)).toEqual({ x: 60, y: 140, width: 300, height: 360 })
  expect(cutOf(smaller, shown, page)).toEqual({ originX: 0, originY: 750, width: 1875, height: 2250 })
})

test("a frame never leaves the photo or closes", () => {
  const corner = { ...none, left: true, bottom: true }
  expect(dragged(shown, corner, -500, 900, shown)).toEqual(shown)
  expect(dragged(shown, corner, 900, -900, shown)).toEqual({ x: 296, y: 60, width: 64, height: 64 })
  const small = { x: 100, y: 100, width: 40, height: 40 }
  expect(grabbed(small, 110, 125)).toEqual({ ...none, left: true, bottom: true })
})

test("only a big photo is made smaller", () => {
  expect(shrunk({ width: 1600, height: 900 })).toEqual({ width: 1600, height: 900 })
  expect(shrunk(page)).toEqual({ width: null, height: 1600 })
  expect(shrunk({ width: 4000, height: 3000 })).toEqual({ width: 1600, height: null })
})
