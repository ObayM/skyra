import { expect, test } from "bun:test"
import { margin, pinched, rangeOf, shifted, stretched, wholeSky, within, zoomed, zoomRange } from "../../src/sky/camera"

const view = { width: 412, height: 650 }
const area = { x: 100, y: 60, w: 900, h: 400 }

test("the whole sky fits with a margin and sits in the middle", () => {
  const { scale, x, y } = wholeSky(area, view)
  expect(x + area.x * scale).toBeCloseTo(margin)
  expect(x + (area.x + area.w) * scale).toBeCloseTo(view.width - margin)
  expect(y + (area.y + area.h / 2) * scale).toBeCloseTo(view.height / 2)
  expect(within(x, rangeOf(area.x, area.w, scale, view.width))).toBeCloseTo(x)
  expect(within(y, rangeOf(area.y, area.h, scale, view.height))).toBeCloseTo(y)
})

test("a sky of one star is not blown up", () => {
  expect(wholeSky({ x: 500, y: 250, w: 6, h: 30 }, view).scale).toBe(1.25)
})

test("zooming keeps the point under the finger still", () => {
  const spot = (300 - -40) / 0.8
  expect(zoomed(-40, 300, 0.8, 2) + spot * 2).toBeCloseTo(300)
})

test("a sheet over the sky leaves room to pull the lowest star above it", () => {
  const open = rangeOf(area.y, area.h, 2, view.height)
  const covered = rangeOf(area.y, area.h, 2, view.height, 200)
  expect(covered).toEqual({ least: open.least - 200, most: open.most })
})

test("pulling past the edge gives less and less, and never jumps", () => {
  const range = { least: -100, most: 0 }
  expect(stretched(-50, range, 400)).toBe(-50)
  expect(stretched(1, range, 400)).toBeLessThan(1)
  expect(stretched(300, range, 400)).toBeGreaterThan(stretched(200, range, 400))
  expect(stretched(9999, range, 400)).toBeLessThan(400)
})

test("a pinch slows down past the closest and widest zoom", () => {
  const range = zoomRange(area, view)
  expect(pinched(1, 1.1, range)).toBeCloseTo(1.1)
  expect(pinched(range.most, 1.1, range)).toBeLessThan(range.most * 1.05)
  expect(pinched(range.most * 1.1, 0.9, range)).toBeCloseTo(range.most * 0.99)
})

test("the sky only moves for a star that is hidden or at the edge", () => {
  expect(shifted(-20, 200, 400, 40)).toBe(-20)
  expect(shifted(-20, 500, 400, 40)).toBe(-300)
})
