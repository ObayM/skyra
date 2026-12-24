import { expect, test } from "bun:test"
import { bare, changesIn, draftOf, editOf, isChanged, isReady, lookOn, shownIn, withoutVersion, written } from "../../src/cards/edit"
import type { Draft } from "../../src/data/records"
import { openStore } from "../../src/data/store"
import { bunDatabase } from "../data/bun"

const scene = { objects: [] }
const rich: Draft = { front: "Q", back: "A", subject: "s1", chat: "c1", concept: "Force", frontScene: scene, backPicture: "a.png", versions: [{ front: "Q2", back: "A2" }] }
const time = Date.parse("2026-12-24T09:00:00Z")

test("an edit keeps the scene, picture, versions and schedule", () => {
  const store = openStore(bunDatabase(), () => time)
  const id = store.add(rich)
  store.grade(id, 3, 9)
  const before = store.card(id)!
  const start = editOf(before, "s1")
  store.change(id, changesIn(start, written(start, 0, "front", " Better ")))
  expect(store.card(id)).toEqual({ ...before, front: "Better" })
})

test("only what changed is written", () => {
  const start = editOf(rich, "s1")
  expect(changesIn(start, start)).toEqual({})
  expect(isChanged(start, written(start, 0, "front", "Q"))).toBe(false)
  expect(changesIn(start, { ...start, subject: "s2" })).toEqual({ subject: "s2", chat: "" })
  expect(changesIn(start, bare(start, "front"))).toEqual({ frontScene: null, frontPicture: "" })
  expect(changesIn(start, written(start, 1, "back", "New"))).toEqual({ front: "Q", back: "A", versions: [{ front: "Q2", back: "New" }] })
  expect(changesIn(start, withoutVersion(start, 1))).toEqual({ front: "Q", back: "A", versions: [] })
})

test("the preview shows looks on the first version only, and not removed ones", () => {
  const start = editOf(rich, "s1")
  expect([lookOn(rich, start, "front"), lookOn(rich, start, "back"), lookOn(null, start, "back")]).toEqual(["scene", "picture", null])
  expect(shownIn(rich, start, 0)).toMatchObject({ front: "Q", frontScene: scene, backPicture: "a.png" })
  expect(shownIn(rich, start, 1)).toEqual({ front: "Q2", back: "A2" })
  const bared = bare(start, "front")
  expect(lookOn(rich, bared, "front")).toBeNull()
  expect(shownIn(rich, bared, 0)).toMatchObject({ frontScene: null, backPicture: "a.png" })
})

test("a new card needs both sides", () => {
  const start = editOf(null, "s1")
  const half = written(start, 0, "front", "Q ")
  expect([isReady(start), isReady(half), isReady(written(half, 0, "back", "A"))]).toEqual([false, false, true])
  expect(draftOf(written(half, 0, "back", "A"))).toEqual({ front: "Q", back: "A", subject: "s1" })
})
