import { expect, test } from "bun:test"
import { growth, type LessonOrder } from "../../src/growth"
import { grown } from "../src/grow"

const say = (id: string, text: string) => ({ id, pos: 1, role: "agent", text })
const exercise = { id: "e", pos: 2, role: "exercise", pose: { exercise: { kind: "quiz" } }, progress: {} }
const lesson = (steps: LessonOrder["steps"], at = 0): LessonOrder => ({ type: "lesson", id: "1", steps, at, notation: "latin", title: "Orbits" })

test("only what changed is sent, and the page ends up the same", () => {
  const before = lesson([{ id: "a", messages: [say("a", "One"), exercise] }, { id: "b", messages: [say("b", "Two")] }])
  const solved = { ...exercise, pose: { exercise: { kind: "quiz" } }, progress: { outcome: "right" } }
  const after = lesson([{ id: "a", messages: [say("a", "One"), solved], reply: say("r", "Right.") }, { id: "c", messages: [say("c", "New")] }, { id: "b", messages: [say("b", "Two")] }], 1)
  const order = growth(before, after)!
  expect(order.messages.map(({ id }) => id)).toEqual(["e", "r", "c"])
  expect(order.at).toBe(1)
  const page = grown(before as never, JSON.parse(JSON.stringify(order)))
  expect(page.steps).toEqual(after.steps as never)
  expect(page.steps[2]).toBe(before.steps[1] as never)
  expect(page.steps[0]!.messages[1]!.pose).toBe(exercise.pose)
})

test("nothing new sends nothing", () => {
  const steps = () => [{ id: "a", messages: [say("a", "One"), exercise] }]
  expect(growth(lesson(steps()), lesson(steps()))).toBeNull()
})
