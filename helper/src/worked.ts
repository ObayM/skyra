import { compileSlide, type Compiled } from "./exercise.ts"
import { compileScene } from "./scene.ts"

type Wrong = { line: string; why: string }
export type Blank = { step: number; wrong: Wrong[] }
type Line = { tex: string; why?: string }

const coloured = /\\textcolor\{primary\}\{((?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*)\}/g
const takesNext = /(?:[\^_]|\\(?:sqrt|vec|hat|bar|overline|mathrm))\s*$/
const plain = (tex: string) =>
  tex.replace(coloured, (_, inner, at) => {
    const before = tex.slice(0, at)
    return takesNext.test(before) ? `{${inner}}` : /\\[a-zA-Z]+$/.test(before) ? ` ${inner}` : inner
  })
const same = (one: string, other: string) => one.replace(/\s+/g, "") === other.replace(/\s+/g, "")
const quoted = (text: string) => `"${text.replace(/\s*\n\s*/g, " ").replace(/(\\.)|"/g, (_, kept) => kept ?? '\\"')}"`

function blankProblem(blanks: Blank[], count: number) {
  for (const { step, wrong } of blanks) {
    if (step === 1) return "Step 1 is where the problem starts, so it can't be a blank. Put the blank on a later step."
    if (step > count) return `There is no step ${step} to leave blank. The solution has ${count} steps.`
    if (blanks.filter(blank => blank.step === step).length > 1) return `Step ${step} is blank twice. Give each blank once, with all its wrong lines.`
    if (wrong.length < 1 || wrong.length > 3) return `The blank on step ${step} needs 1 to 3 wrong lines. You gave ${wrong.length}.`
  }
  return null
}

async function wrongLine({ line, why }: Wrong): Promise<Line | { error: string }> {
  const made = await compileSlide(`worked "x" {\nstep "1"\nstep ${quoted(line)} { why: ${quoted(why)} }\n}`)
  if ("error" in made) return { error: made.raw }
  const { tex, why: reason } = made.slide.body[0].steps[1]
  return { tex: plain(tex), why: reason }
}

async function choices(right: Line, { step, wrong }: Blank): Promise<{ options: Line[] } | { error: string }> {
  const answer = plain(right.tex)
  const options: Line[] = [{ tex: answer }]
  for (const given of wrong) {
    const line = await wrongLine(given)
    const about = `In the blank on step ${step}, the wrong line "${given.line}"`
    if ("error" in line) return { error: `${about}: ${line.error}` }
    if (same(line.tex, answer)) return { error: `${about} is the same as the right one. Write a mistake learners make there.` }
    if (options.some(option => same(option.tex, line.tex))) return { error: `${about} is there twice.` }
    options.push(line)
  }
  return { options }
}

export async function compileWorked(block: string, skill: string, blanks: Blank[] = [], sceneSource?: string): Promise<Compiled> {
  if (!skill.trim()) return { error: "Give skill: the concept in a few words." }
  if (/^\s*worked\s*(""\s*)?\{/.test(block)) return { error: 'Give the solution a title, the problem it solves: worked "Solve $2x + 3 = 11$." { ... }' }
  if (/^\s*worked\b/.test(block) && (block.match(/\bstep\s*"/g) ?? []).length < 2) return { error: "A worked solution has 2 to 8 steps, one line of working in each." }
  const shown = sceneSource ? await compileScene(sceneSource) : null
  if (shown && "error" in shown) return { error: `In the scene: ${shown.error}` }
  const made = await compileSlide(block)
  if ("error" in made) return { error: made.error }
  const { body = [], exercise } = made.slide
  const [solution] = body
  if (body.length !== 1 || exercise || solution.kind !== "worked") return { error: 'Write exactly one worked "problem" { ... } block and nothing else.' }
  const { title, steps: lines, text } = solution
  if (lines.length > 8) return { error: `A worked solution has 2 to 8 steps. You gave ${lines.length}, so join the small ones or solve a shorter problem.` }
  if (lines.some((line: any) => line.detail)) return { error: "Skyra can't show detail yet. Put the finer step on a line of its own, or in the why." }
  const refused = blankProblem(blanks, lines.length)
  if (refused) return { error: refused }
  const steps: object[] = []
  for (const [i, line] of lines.entries()) {
    const blank = blanks.find(({ step }) => step === i + 1)
    const picks = blank && (await choices(line, blank))
    if (picks && "error" in picks) return { error: picks.error }
    steps.push(picks ? { ...line, options: picks.options, correct: 0 } : line)
  }
  const worked = { kind: "worked", prompt: title, skill: skill.trim(), hints: [], ...(text ? { text } : {}), steps }
  return shown ? { exercise: worked, scene: shown.scene } : { exercise: worked }
}
