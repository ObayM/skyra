import { expect, test } from "bun:test"
import { describePlacement, emptyPlacement, isExample, placementDone, solution, workedAt, workedStep, wrongPicks } from "../../app/answers.mjs"
import { compileExercise } from "../src/exercise.ts"
import { compileWorked, type Blank } from "../src/worked.ts"

const equation = String.raw`worked "Solve $2x + 3 = 11$." {
  step "2x + 3 = 11" { why: "What we have." }
  step "2x = \new{8}" { why: "Take $3$ from both sides." }
  step "x = \new{4}" { why: "Halve both sides." }
  > So $x = 4$.
}`
const adding = { line: "2x = 14", why: "Adding moves it further away." }
const blank = (step: number, ...wrong: Blank["wrong"]) => ({ step, wrong })
const work = (limn: string, blanks?: Blank[], scene?: string) => compileWorked(limn, "Linear equations", blanks, scene)

async function compiled(blanks?: Blank[]) {
  const result = await work(equation, blanks)
  if ("error" in result) throw new Error(result.error)
  return result.exercise
}

async function refusal(limn: string, blanks?: Blank[]) {
  const result = await work(limn, blanks)
  return "error" in result ? result.error : "no error"
}

test("an example keeps every line with its reason, and is read to the end", async () => {
  const ex = await compiled()
  expect(ex).toEqual({
    kind: "worked",
    prompt: "Solve $2x + 3 = 11$.",
    skill: "Linear equations",
    hints: [],
    text: "So $x = 4$.",
    steps: [
      { tex: "2x + 3 = 11", why: "What we have." },
      { tex: "2x = \\textcolor{primary}{8}", why: "Take $3$ from both sides." },
      { tex: "x = \\textcolor{primary}{4}", why: "Halve both sides." },
    ],
  })
  expect(isExample(ex)).toBe(true)
  const read = workedStep(ex, workedStep(ex, emptyPlacement(ex)))
  expect(placementDone(ex, read)).toBe(true)
})

test("a blank offers the right line among the wrong ones, with no colour to give it away", async () => {
  const ex = await compiled([blank(2, adding, { line: String.raw`2x = \new{\frac{11}{3}}`, why: 'A "3" added is taken away.' })])
  expect(ex.steps[1]).toEqual({
    tex: "2x = \\textcolor{primary}{8}",
    why: "Take $3$ from both sides.",
    options: [{ tex: "2x = 8" }, { tex: "2x = 14", why: "Adding moves it further away." }, { tex: "2x = \\frac{11}{3}", why: 'A "3" added is taken away.' }],
    correct: 0,
  })
  expect(isExample(ex)).toBe(false)
  const start = emptyPlacement(ex)
  expect(workedAt(ex, start)).toBe(1)
  const done = workedStep(ex, workedStep(ex, start, 1), 0)
  expect(placementDone(ex, done)).toBe(true)
  expect(wrongPicks(ex, done)).toBe(1)
  expect(describePlacement(ex, solution(ex))).toBe("line 2: $2x = 8$")
})

test("taking the colour out keeps the maths whole", async () => {
  const powers = String.raw`worked "Simplify." {
  step "x^3 \cdot x^9"
  step "x^\new{12} \cdot\new{y}"
}`
  const result = await work(powers, [blank(2, { line: "x^{27}", why: "You multiplied the powers." })])
  expect("exercise" in result && result.exercise.steps[1].options[0].tex).toBe("x^{12} \\cdot y")
})

test("a scene can come with it", async () => {
  expect(await work(equation, undefined, "scene plane {\n  x: [0, 4]\n  y: [0, 4]\n}")).toHaveProperty("scene.space.type", "plane")
  expect(await work(equation, undefined, "scene plane {")).toHaveProperty("error", expect.stringContaining("In the scene:"))
})

test("a solution that can't be shown is sent back with the reason", async () => {
  expect(await refusal(equation.replace(/"Solve.*?" /, ""))).toStartWith("Give the solution a title")
  expect(await refusal(equation.replace(/"Solve.*?"/, '""'))).toStartWith("Give the solution a title")
  expect(await refusal('worked "Solve." {\n  step "x = 4"\n}')).toBe("A worked solution has 2 to 8 steps, one line of working in each.")
  expect(await refusal(`worked "Count." {\n${Array.from({ length: 9 }, (_, i) => `  step "${i}"`).join("\n")}\n}`)).toContain("You gave 9")
  expect(await refusal('worked "Solve." {\n  step "2x = 8"\n  step "x = 4" { detail { step "8 / 2 = 4" } }\n}')).toStartWith("Skyra can't show detail yet.")
  expect(await refusal('quiz {\n  ask "Which?"\n  * "a"\n  - "b"\n  skill: "x"\n}')).toStartWith("Write exactly one worked")
  expect(await refusal(`${equation}\n${equation}`)).toStartWith("Write exactly one worked")
  expect(await refusal(equation.replace("x = \\new{4}", "$x = 4$"))).toContain("line 4: a step is the math itself")
  expect(await compileWorked(equation, " ")).toEqual({ error: "Give skill: the concept in a few words." })
  expect(await compileExercise(equation, false)).toEqual({ error: "A worked solution goes through work_example, not ask_exercise." })
})

test("a blank that can't work is sent back with the reason", async () => {
  expect(await refusal(equation, [blank(1, adding)])).toStartWith("Step 1 is where the problem starts")
  expect(await refusal(equation, [blank(4, adding)])).toBe("There is no step 4 to leave blank. The solution has 3 steps.")
  expect(await refusal(equation, [blank(2, adding), blank(2, adding)])).toStartWith("Step 2 is blank twice.")
  expect(await refusal(equation, [blank(2)])).toBe("The blank on step 2 needs 1 to 3 wrong lines. You gave 0.")
  expect(await refusal(equation, [blank(2, { line: "2x=8", why: "No." })])).toBe('In the blank on step 2, the wrong line "2x=8" is the same as the right one. Write a mistake learners make there.')
  expect(await refusal(equation, [blank(2, adding, adding)])).toContain("is there twice")
  expect(await refusal(equation, [blank(2, { line: "$2x = 14$", why: "No." })])).toBe('In the blank on step 2, the wrong line "$2x = 14$": a step is the math itself, so leave out the $ around it, like step "2x = 8"')
  expect(await refusal(equation, [blank(2, { line: "2x = 14", why: " " })])).toContain("why: is empty")
})
