import { expect, test } from "bun:test"
import { follow } from "../src/follow"

const flick = (...xs: number[]) => lift(xs.at(-1)!, ...xs)

function lift(at: number, ...xs: number[]) {
  const area = Object.assign(new EventTarget(), { setPointerCapture() {} })
  const ends: number[] = []
  follow(area as unknown as HTMLElement, { current: { start: () => 0, move() {}, end: x => ends.push(x), cancel() {} } })
  const send = (name: string, x: number) => area.dispatchEvent(Object.assign(new Event(name), { pointerId: 1, isPrimary: true, button: 0, clientX: x, clientY: 0 }))
  send("pointerdown", xs[0]!)
  xs.slice(1).forEach(x => send("pointermove", x))
  send("pointerup", at)
  return ends
}

test("a flick that arrives as one jump travels as far as a smooth one", () => {
  expect(flick(300, 60)).toEqual([-235])
  expect(flick(300, 290, 200, 60)).toEqual([-235])
})

test("a slow frame leaves the last stretch to the lift", () => {
  expect(lift(60, 300, 290, 211)).toEqual([-235])
})

test("a touch that barely moves is not a swipe", () => {
  expect(flick(300, 297)).toEqual([])
})
