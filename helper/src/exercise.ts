const limn = () => import(process.env.LIMN ?? new URL("../../../limn/dist/index.js", import.meta.url).href)

type Compiled = { exercise: any } | { error: string }

const wrapper = `lesson "x" { slide "y" { id: "ex"\n`

const kinds = ["quiz", "numeric", "match", "order", "sort", "table", "build"]

function problem(exercise: any, block: string, guess: boolean) {
  if (!kinds.includes(exercise.kind)) return `Skyra shows quiz, numeric, match, order, sort, table and build exercises, not ${exercise.kind}.`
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

export async function compileExercise(block: string, guess: boolean): Promise<Compiled> {
  const { compileLesson, CompileError, formatCompileError } = await limn()
  const unmarked = guess && block.match(options)?.filter(option => option.trim() === "*").length !== 1
  const source = unmarked ? markFirst(block) : block
  let lesson
  try {
    lesson = compileLesson(`${wrapper}${source}\n} }`)
  } catch (error) {
    if (!(error instanceof CompileError)) throw error
    const inBlock = error.line && error.line > 1 && error.line <= block.split("\n").length + 1
    const moved = new CompileError(error.raw, inBlock ? error.line - 1 : undefined, inBlock ? error.col : undefined, error.hint)
    return { error: formatCompileError(block, moved) }
  }
  const exercise = lesson.slides[0]?.exercise
  if (!exercise) return { error: "Write exactly one exercise block: quiz, numeric, match, order, sort, table or build." }
  const refused = problem(exercise, block, guess)
  if (refused) return { error: refused }
  if (unmarked) delete exercise.correct
  return { exercise }
}
