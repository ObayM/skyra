import { expect, test } from "bun:test"
import { Teaching, teachIn } from "../src/teaching.ts"

function watched() {
  const seen: string[] = []
  return { seen, teaching: new Teaching((text, first) => seen.push(first ? `>${text}` : text), () => seen.push("drawing")) }
}

const streamed = (teaching: Teaching, tool: string, input: object) => {
  teaching.begin(tool)
  for (const piece of JSON.stringify(input).match(/[^]{1,7}/g)!) teaching.stream(piece)
}

test("teach is read out of a tool call that is still being written", () => {
  expect(teachIn('{"te')).toEqual({ text: "", whole: false })
  expect(teachIn('{"teach": "The $\\\\frac')).toEqual({ text: "The $\\frac", whole: false })
  expect(teachIn('{"teach": "a\\')).toEqual({ text: "a", whole: false })
  expect(teachIn('{"teach": "a\\u06')).toEqual({ text: "a", whole: false })
  expect(teachIn('{"teach":"a\\u0627\\n\\"b\\"","limn":"quiz')).toEqual({ text: 'aا\n"b"', whole: true })
  expect(teachIn('{"limn":"ask \\"teach\\": \\"no\\""')).toEqual({ text: "", whole: false })
})

test("it reaches the learner once as it streams, then the drawing starts", () => {
  const { seen, teaching } = watched()
  const teach = "الرحم **ضعيف**\nلأن"
  streamed(teaching, "ask_exercise", { teach, limn: "quiz {}" })
  teaching.say("ask_exercise", teach)
  expect(seen.at(-1)).toBe("drawing")
  expect(seen.slice(0, -1).join("")).toBe(`>${teach}`)
  teaching.done()
  teaching.say("show_scene", "Next idea")
  expect(seen.at(-1)).toBe(">Next idea")
})

test("a card sent again after an error doesn't repeat its teaching, another tool's teaching still shows", () => {
  const { seen, teaching } = watched()
  teaching.say("show_scene", "Watch the slope.")
  teaching.miss()
  streamed(teaching, "show_scene", { teach: "Watch the slope now.", limn: "" })
  teaching.say("show_scene", "Watch the slope now.")
  teaching.miss()
  streamed(teaching, "ask_exercise", { teach: "In words.", limn: "" })
  expect(seen.filter(text => text !== "drawing").join("")).toBe(">Watch the slope.>In words.")
})

test("two calls written at once show their teaching in order", () => {
  const { seen, teaching } = watched()
  streamed(teaching, "show_scene", { teach: "One.", limn: "" })
  streamed(teaching, "ask_exercise", { teach: "Two.", limn: "" })
  teaching.say("show_scene", "One.")
  teaching.done()
  teaching.say("ask_exercise", "Two.")
  expect(seen.filter(text => text !== "drawing").join("")).toBe(">One.>Two.")
})

test("a plan that arrives mid-sentence waits for the teaching to end", () => {
  const { seen, teaching } = watched()
  teaching.begin("ask_exercise")
  teaching.stream('{"teach": "The uterus is ')
  teaching.between(() => seen.push("planned"))
  teaching.stream('weak.", "limn')
  expect(seen).toEqual([">The uterus is ", "weak.", "planned", "drawing"])
  teaching.done()
  teaching.between(() => seen.push("now"))
  expect(seen.at(-1)).toBe("now")
})
