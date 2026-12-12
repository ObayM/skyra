import { expect, test } from "bun:test"
import { examFrom, examiner } from "../src/exam.ts"
import { fields } from "../src/teacher.ts"

const exam = (difficulty: string, scope = "") => examFrom({ difficulty, scope, count: 5 })!

test("every field's exam keeps the lesson's writing, Limn and cards, and none of its lesson flow", () => {
  for (const field of fields) {
    const prompt = examiner(exam("hard"), field, true)
    for (const kept of ["<lesson_language>", "<math_notation>arabic</math_notation>", "How you write:", "Limn, the scene language.", "\n\nquiz {", "Pick the kind that fits the idea", "Checking the pad:"]) expect(prompt).toContain(kept)
    for (const dropped of ["How you teach:", "plan_lesson", "next_lesson", "guess: true", "Never give the final answer", "Exercises:\n"]) expect(prompt).not.toContain(dropped)
    expect(prompt.length).toBeLessThan(18000)
  }
})

test("the exam names its level and scope, and a subject exam reads past papers first", () => {
  const brutal = examiner(exam("brutal", "chapter 3, organic acids"), "chemistry", true)
  expect(brutal).toContain(`- 5 questions, one at a time. No timer.\n- It covers "chapter 3, organic acids".`)
  expect(brutal).toContain("Its level is Brutal.")
  expect(brutal).toContain("Before question 1:\n- Look for past papers")
  expect(brutal).toContain("درجات")
  expect(examiner(exam("exam"), "chemistry", true)).toContain("It covers the whole subject.")
  expect(examiner(exam("exam"), "chemistry", true)).toContain("Its level is Exam level.")
})

test("an exam with no subject writes its own questions and cites no pages", () => {
  const free = examiner(exam("hard", "Kepler's laws"), "other", false)
  expect(free).toContain("There are no books for this exam.")
  expect(free).not.toContain("past papers in the folder")
  expect(free).not.toContain("page 34")
  expect(examiner(exam("hard"), "other", false)).toContain("It covers what the learner names. Ask them in one short line first.")
})

test("an exam needs a known level and a whole number of questions", () => {
  expect(examFrom({ difficulty: "easy", count: 5 })).toBeNull()
  expect(examFrom({ difficulty: "hard", count: 0 })).toBeNull()
  expect(examFrom({ difficulty: "hard", count: 2.5 })).toBeNull()
  expect(examFrom(undefined)).toBeNull()
  expect(examFrom({ difficulty: "hard", count: 10, marks: [{ number: 1, result: "right" }, { number: 2, result: "maybe" }] })).toEqual({
    difficulty: "hard",
    scope: "",
    count: 10,
    marks: [{ number: 1, result: "right" }],
    owed: false,
    finished: false,
  })
})
