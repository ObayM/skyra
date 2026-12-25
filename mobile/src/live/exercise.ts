import { checkNumber, describePlacement, isExample, matchRights, placedRight, placementDone, tracePath } from "../../../app/answers.mjs"

export type Pose = { exercise: any; scene?: any; guess?: boolean; recall?: boolean; probe?: boolean; number?: number; total?: number }
type Note = { tone: "wrong" | "plain"; given?: unknown; missed?: number; last?: boolean; miss?: boolean; finished?: boolean; hint?: number }
type Outcome = "picked" | "read" | "right" | "with_misses" | "out_of_tries" | "asked_for_answer"
export type Progress = { tries?: unknown[]; draft?: unknown; outcome?: Outcome | ""; star?: boolean; held?: boolean; hints?: number; note?: Note | null }

const typed = (exercise: any) => exercise.kind === "quiz" || exercise.kind === "numeric"
const stepping = (exercise: any) => exercise.kind === "moves" || !!exercise.path || (exercise.kind === "worked" && !isExample(exercise))

export function givenOf(exercise: any, value: any) {
  if (exercise.kind === "quiz") return exercise.options[value]?.text
  if (exercise.kind === "numeric") return String(value ?? "").trim()
  if (exercise.kind !== "match") return value
  const rights = matchRights(exercise)
  return value.map((right: string | null) => (right === null ? null : rights.indexOf(right)))
}

function isRight(exercise: any, given: any) {
  if (exercise.kind === "quiz") return given === exercise.options[exercise.correct]?.text
  return exercise.kind === "numeric" ? checkNumber(given, exercise).verdict === "right" : placedRight(exercise, given)
}

function finished(exercise: any, given: any) {
  if (exercise.kind === "quiz") return exercise.options.some((option: any) => option.text === given)
  return exercise.kind === "numeric" ? checkNumber(given, exercise).verdict !== "unreadable" : placementDone(exercise, given)
}

function allowedTries(exercise: any, exam: boolean) {
  if (exam) return 1
  return exercise.kind === "quiz" ? Math.min(2, exercise.options.length - 1) : 3
}

function missed(exercise: any, tries: unknown[], given: unknown, exam: boolean): Progress {
  if (stepping(exercise)) return { outcome: "with_misses", note: { tone: "plain", finished: true } }
  const count = tries.filter(earlier => !isRight(exercise, earlier)).length + 1
  const last = count >= allowedTries(exercise, exam)
  return { outcome: last ? "out_of_tries" : "", note: { tone: "wrong", given, missed: count, last } }
}

export function drafted({ exercise }: Pose, progress: Progress, draft: any): Progress {
  if (!exercise.path) return { ...progress, draft }
  return { ...progress, draft, note: tracePath(exercise.path, draft).lastMissed ? { tone: "wrong", miss: true } : null }
}

export const finishesItself = ({ exercise }: Pose, draft: any) => stepping(exercise) && placementDone(exercise, draft)

export function answered(pose: Pose, progress: Progress, given: unknown, rules: { exam: boolean; newStar: () => boolean }): Progress {
  const { exercise, guess, recall, probe } = pose
  if (!finished(exercise, given)) return { ...progress, note: { tone: "plain" } }
  if (isExample(exercise)) return { ...progress, draft: given, outcome: "read" }
  const kept = typed(exercise) || exercise.kind === "reach" ? progress : { ...progress, draft: given, ...(stepping(exercise) ? { note: null } : {}) }
  const tries = progress.tries ?? []
  const next = { ...kept, tries: [...tries, given] }
  if (guess) return { ...next, outcome: "picked" }
  if (isRight(exercise, given)) return { ...next, outcome: "right", ...(recall ? { held: !tries.length && !progress.hints } : {}), star: !recall && !probe && exercise.kind !== "worked" && rules.newStar() }
  return { ...next, ...missed(exercise, tries, given, rules.exam) }
}

export function hinted({ exercise }: Pose, progress: Progress): Progress {
  const seen = progress.hints ?? 0
  const all = exercise.hints?.length ?? 0
  return { ...progress, hints: Math.min(seen + 1, all), note: { tone: "plain", hint: Math.min(seen, all) } }
}

export const revealed = (progress: Progress): Progress => ({ ...progress, outcome: "asked_for_answer", note: null })

export function resultOf({ exercise, scene, guess, recall, probe }: Pose, { tries, outcome, hints = 0, star }: Progress, completesPlan: boolean) {
  if (isExample(exercise)) return `<exercise_result>${JSON.stringify({ skill: exercise.skill, result: outcome, worked: "example" })}</exercise_result>`
  const answers = typed(exercise) ? tries : (tries ?? []).map(given => describePlacement(exercise, given, scene))
  const body = guess
    ? { guess: tries?.[0], ...(exercise.correct === undefined ? {} : { matches_your_answer: isRight(exercise, tries?.[0]) }) }
    : { skill: exercise.skill, result: outcome, answers, hints_seen: hints, ...(recall ? { recall } : probe ? { probe } : exercise.kind === "worked" ? { worked: "blanks" } : outcome === "right" ? { new_star: star } : {}), ...(star && completesPlan ? { plan_complete: true } : {}) }
  return `<exercise_result>${JSON.stringify(body)}</exercise_result>`
}
