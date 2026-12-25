import { limn } from "./limn.ts"
import { compileScene } from "./scene.ts"

export type Compiled = { exercise: any; scene?: any } | { error: string }

const wrapper = `lesson "x" { slide "y" { id: "ex"\n`

const kinds = ["quiz", "numeric", "match", "order", "sort", "table", "build", "hotspot", "mark", "moves", "place", "reach"]

function outside(target: any, space: any) {
  const [x0, x1] = space.xDomain ?? []
  const [y0, y1] = space.yDomain ?? []
  return target.x < x0 || target.x > x1 || target.y < y0 || target.y > y1
}

function problem(exercise: any, block: string, guess: boolean, scene: any) {
  if (!kinds.includes(exercise.kind)) return `Skyra shows quiz, numeric, match, order, sort, table, build, hotspot, mark, moves, place and reach exercises, not ${exercise.kind}.`
  if (exercise.kind === "hotspot" && !scene) return "A hotspot is tapped on a scene, and this one has none. Send the figure or graph as scene with it."
  if (exercise.kind === "hotspot" && exercise.target && outside(exercise.target, scene.space)) return `The target sits at (${exercise.target.x}, ${exercise.target.y}), outside the scene. Targets are scene coordinates, not pixels.`
  if (guess && exercise.kind !== "quiz") return "A guess is a quiz. Rewrite it as quiz { ... }."
  if (exercise.vary) return "Skyra can't use vary yet. Write the exercise with fixed numbers."
  if (!guess && !exercise.skill) return `Add skill: "<the concept, a few words>" so the learner's star has a name.`
  if (exercise.kind === "numeric" && !/^\s*expect\s*:/m.test(block)) return "Add expect: <the working as an expression> so the answer gets checked."
  return null
}

const options = /^(\s*)[-*](?=\s*")/gm

function markFirst(block: string) {
  let first = true
  return block.replace(options, (_, indent) => {
    const mark = first ? "*" : "-"
    first = false
    return indent + mark
  })
}

function mixed(text: string) {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b)
  return (h ^ (h >>> 13)) >>> 0
}

function shuffleOptions(quiz: any) {
  const right = quiz.options[quiz.correct]
  const place = new Map(quiz.options.map((option: any) => [option, mixed(`${quiz.prompt}\n${option.text}`)]))
  quiz.options.sort((a: any, b: any) => (place.get(a) as number) - (place.get(b) as number))
  quiz.correct = quiz.options.indexOf(right)
}

export async function compileSlide(source: string, block = source, sceneSource?: string): Promise<{ slide: any } | { error: string; raw: string }> {
  const { compileLesson, CompileError, formatCompileError } = await limn()
  const before = sceneSource ? `${sceneSource}\n` : ""
  const first = before.split("\n").length + 1
  try {
    return { slide: compileLesson(`${wrapper}${before}${source}\n} }`).slides[0] ?? {} }
  } catch (error) {
    if (!(error instanceof CompileError)) throw error
    const inBlock = error.line && error.line >= first && error.line < first + block.split("\n").length
    const moved = new CompileError(error.raw, inBlock ? error.line - first + 1 : undefined, inBlock ? error.col : undefined, error.hint)
    return { error: formatCompileError(block, moved), raw: error.raw }
  }
}

export async function compileExercise(block: string, guess: boolean, sceneSource?: string): Promise<Compiled> {
  if (!sceneSource && /^\s*place\b/.test(block)) return { error: "A place puts names on spots of a scene, and this one has none. Send the figure, flow or chart as scene with it." }
  if (!sceneSource && /^\s*reach\b/.test(block)) return { error: "A reach is answered by moving a scene, and this one has none. Send the scene to move as scene with it." }
  const shown = sceneSource ? await compileScene(sceneSource) : null
  if (shown && "error" in shown) return { error: `In the scene: ${shown.error}` }
  const unmarked = guess && block.match(options)?.filter(option => option.trim() === "*").length !== 1
  const made = await compileSlide(unmarked ? markFirst(block) : block, block, sceneSource)
  if ("error" in made) return { error: made.error }
  const { exercise } = made.slide
  if (!exercise && made.slide.body?.some((part: any) => part.kind === "worked")) return { error: "A worked solution goes through work_example, not ask_exercise." }
  if (!exercise) return { error: "Write exactly one exercise block: quiz, numeric, match, order, sort, table, build, hotspot, mark, moves, place or reach." }
  const refused = problem(exercise, block, guess, shown?.scene)
  if (refused) return { error: refused }
  if (exercise.kind === "quiz") shuffleOptions(exercise)
  if (unmarked) delete exercise.correct
  return shown ? { exercise, scene: shown.scene } : { exercise }
}
