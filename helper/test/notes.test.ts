import { expect, test } from "bun:test"
import { withNotes } from "../src/notes.ts"

const chat = { language: "", notation: "", field: "maths" as const }
const noteOf = (text: string, more = {}) => /<teaching_note>([\s\S]*)<\/teaching_note>$/.exec(withNotes({ ...chat, ...more }, text) as string)?.[1] ?? ""
const result = (fields: object) => `<exercise_result>${JSON.stringify({ skill: "Linear equations", ...fields })}</exercise_result>`
const lost = "It didn't click for them."

test("a learner who says it didn't click gets a check on what's missing", () => {
  expect(noteOf("<didnt_click>Solve $2x + 3 = 11$.</didnt_click>\n\nIt didn't click")).toStartWith(lost)
  for (const said of [
    "I'm lost", "im totally lost", "you lost me", "I don't get it", "i still don’t understand why", "Didn't get this step", "but I can't understand the last line",
    "it didn't click", "this doesn’t really click for me", "still not clicking", "This makes no sense", "it doesn't make any sense", "I'm confused",
    "مش فاهم حاجة", "مش فاهمة الخطوة دي", "مفهمتش", "تهت", "مش واضح", "مش داخلة دماغي", "الموضوع مش داخل في دماغي", "لم أفهم", "لا افهم هذه الخطوة", "ما فهمت", "ما فهمت الخطوة الثانية", "مو فاهم", "لم تصل الفكرة", "لم تتضح الفكرة", "لم تتضح لي الفكرة", "الفكرة ما وصلت", "مش قادر أفهم",
  ])
    expect([said, noteOf(said).startsWith(lost)]).toEqual([said, true])
})

test("ordinary sentences don't count as being lost", () => {
  for (const said of [
    "Why don't we get 5?", "If patients don't understand the instructions, what should the nurse do?", "I didn't get the same number", "I didn't click the button", "Where is energy lost?",
    "A negative length makes no sense, so x is 3", "I'm not confused anymore", "What is a confusion matrix?", "I think x = 4",
    "انتهت التجربة", "كما فهمت، الناتج 4", "على ما فهمت الميل هو 2", "هل ما فهمته صحيح؟", "فهمت، دوري الآن", "أنا فاهم", "لم تصل الإلكترونات إلى الطرف", "لم تتضح الصورة على الشاشة", "كيف أفهم الميل؟",
  ])
    expect([said, noteOf(said)]).toEqual([said, ""])
})

test("only the learner's own words are read, and never in an exam", () => {
  expect(noteOf("<handoff>\nLearner: مش فاهم\n</handoff>\n\nوالآن؟")).toBe("")
  expect(noteOf("مش فاهم", { exam: {} })).toBe("")
  expect(noteOf("<review_card>\nQuestion: Why?\n</review_card>\n\nI don't get it")).toStartWith("The learner opened this chat beside a saved review card")
  expect(noteOf("<back_after>3 hours</back_after>\n\nI'm lost")).toStartWith(lost)
  expect(noteOf("<back_after>3 hours</back_after>\n\nready")).toStartWith("The learner is back after the break")
})

test("a quick check's result says whether that piece is the missing one", () => {
  expect(noteOf(result({ result: "right", answers: ["2"], probe: true }))).toStartWith("That piece holds.")
  for (const missed of ["out_of_tries", "asked_for_answer", "with_misses"]) expect(noteOf(result({ result: missed, answers: ["5"], probe: true }))).toStartWith("That is likely the missing piece.")
})

test("a second press teaches instead of checking again", () => {
  expect(noteOf("it didn't click")).toContain("about the check you just gave, don't check again: teach that piece now")
})

test("an example leads to a blank, and blanks to one alone", () => {
  expect(noteOf(result({ result: "read", worked: "example" }))).toContain("work_example with a blank on the one step that matters most")
  expect(noteOf(result({ result: "right", worked: "blanks" }))).toContain("Now one alone")
  expect(noteOf(result({ result: "right", worked: "blanks" }))).toContain("on the pad")
  expect(noteOf(result({ result: "right", worked: "blanks" }), { phone: true })).toContain("on paper")
  for (const missed of ["with_misses", "asked_for_answer"]) expect(noteOf(result({ result: missed, worked: "blanks" }))).toContain("with the same step blank")
})

test("a language lesson gets the new notes but none about a scene", () => {
  const languages = { field: "languages" }
  expect(noteOf("I'm lost", languages)).toStartWith(lost)
  expect(noteOf(result({ result: "right", probe: true }), languages)).toStartWith("That piece holds.")
  expect(noteOf(result({ result: "out_of_tries" }), languages)).toBe("")
  expect(noteOf(result({ result: "out_of_tries" }))).toStartWith("They missed this card.")
  expect(noteOf(`<exercise_result>{"guess":"a","matches_your_answer":false}</exercise_result>`)).toStartWith("Their guess was off.")
})
