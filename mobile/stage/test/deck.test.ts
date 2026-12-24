import { expect, test } from "bun:test"
import type { Face } from "../src/contract"
import { deal, emptyDeck, flip, forget, go, leave, show } from "../src/deck"

const card = (id: string): Face => ({ id, front: id, back: id, notation: "latin", source: "" })
const [a, b, c] = ["a", "b", "c"].map(card)
const again = { grade: 1 as const, from: 0, speed: 0 }
const copy = (cards: Face[]) => structuredClone(cards)
const open = () => deal(show(emptyDeck, [a, b], 0))

test("the prepared card becomes the current one as it is", () => {
  const before = open()
  const after = leave(flip(before), again)
  expect(after.now).toBe(before.next)
  expect(after.gone.map(slot => slot.face.id)).toEqual(["a"])
  expect(forget(after, before.now!.key).gone).toEqual([])
})

test("a longer list right behind a grade does not touch the card on screen", () => {
  const thrown = leave(flip(open()), again)
  const longer = deal(go(thrown, copy([a, b, a]), 1))
  expect(longer.now).toEqual(thrown.now)
  expect(longer.now!.face).toBe(thrown.now!.face)
  expect(longer.next).toMatchObject({ at: 2, face: { id: "a" }, flipped: false })
})

test("the same card twice in a row is two cards", () => {
  const alone = deal(show(emptyDeck, [a, a], 0))
  expect(alone.next!.key).not.toBe(alone.now!.key)
  expect(leave(flip(alone), again).now!.flipped).toBe(false)
})

test("undo brings the card back flipped, as a new card", () => {
  const undone = go(leave(flip(open()), again), copy([a, b]), 0, true)
  expect(undone.now).toMatchObject({ at: 0, face: { id: "a" }, flipped: true })
  expect(undone.now!.key).toBeGreaterThan(1)
})

test("a prepared card that is no longer next is dropped", () => {
  expect(go(open(), copy([a, c]), 0).next).toBeNull()
  expect(go(open(), copy([a, b]), 0).next).not.toBeNull()
})

test("an edited card keeps its place and gets its new words", () => {
  const edited = go(flip(open()), [{ ...a, back: "new" }, b], 0)
  expect(edited.now).toMatchObject({ key: 0, flipped: true, face: { back: "new" } })
})

test("an empty list or a place past the end shows nothing", () => {
  expect(show(emptyDeck, [], 0).now).toBeNull()
  expect(go(open(), [a, b], 2).now).toBeNull()
  expect(leave(leave(open(), again), again).now).toBeNull()
})
