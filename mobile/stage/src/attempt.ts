import { exercises } from "limn/components/lesson/exercises/index"

type Pose = { exercise: any; scene?: any; guess?: boolean; recall?: boolean; probe?: boolean; number?: number; total?: number }
type Progress = { tries?: any[]; draft?: any; outcome?: string; star?: boolean; held?: boolean }

export type Attempt = { value: any; state: "open" | "given" | "right" | "wrong" | "shown" }

export function slideOf(id: string, { exercise, scene }: Pose, value?: any) {
  return { id, exercise: { ...exercise, prompt: "", hints: undefined }, scene: exercise.kind === "reach" ? posed(scene, value) : scene } as any
}

export const checkerOf = (exercise: any) => (exercises as Record<string, any>)[exercise.kind]
export const checksItself = (exercise: any) => exercise.kind === "moves" || !!exercise.path

export function blank(pose: Pose): Attempt {
  return { value: checkerOf(pose.exercise).initial(slideOf("", pose)), state: "open" }
}

export function savedAttempt(pose: Pose, progress: Progress = {}): Attempt {
  const { exercise, guess } = pose
  const last = progress.tries?.at(-1)
  if (progress.outcome && guess) return { value: fromSaved(exercise, last), state: "given" }
  if (progress.outcome === "right" || progress.outcome === "with_misses") return { value: fromSaved(exercise, last), state: "right" }
  if (progress.outcome) return { value: shownAnswer(pose, last), state: "shown" }
  return progress.draft ? { value: fromSaved(exercise, progress.draft), state: "open" } : blank(pose)
}

export function shownAnswer(pose: Pose, last?: any) {
  const { exercise } = pose
  const typed = exercise.kind === "quiz" || exercise.kind === "numeric"
  return typed && last !== undefined ? fromSaved(exercise, last) : checkerOf(exercise).solution(slideOf("", pose))
}

function fromSaved(exercise: any, given: any) {
  if (exercise.kind === "quiz") return exercise.options.findIndex((option: any) => option.text === given)
  if (exercise.kind === "match") {
    const rights = [...exercise.pairs.map((pair: any) => pair.right), ...(exercise.decoys ?? [])]
    return given.map((at: number | null) => (at === null ? null : rights[at]))
  }
  if (exercise.kind === "build" || exercise.kind === "order") return given.filter((placed: any) => placed !== null)
  return given
}

function posed(scene: any, values: any = {}) {
  const state = Object.fromEntries(Object.entries<any>(scene.state).map(([name, def]) => [name, name in values ? { ...def, init: values[name] } : def]))
  return { ...scene, state }
}
