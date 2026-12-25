import SlideView from "limn/components/lesson/SlideView"
import { reachStart } from "limn/engine/checks/reach"
import { createContext, memo, useContext, useEffect, useMemo, useRef, useState } from "react"
import { isExample } from "../../../app/answers.mjs"
import { blank, checkerOf, checksItself, savedAttempt, shownAnswer, slideOf, type Attempt } from "./attempt"
import { wordLead } from "./clean"
import type { Message, Notation } from "./contract"
import { Prose } from "./Prose"
import { buzz, tell } from "./shell"
import { useWords } from "./words"

const SAYS_SO = new Set(["numeric", "name", "configuration", "hotspot", "sketch"])

export type Turn = { id: string; solved: boolean; does: "check" | "retry" | "step" | "read" | null; ready: boolean; act(): void }

export type ExerciseProps = { message: Message; notation: Notation; onTurn?(turn: Turn): void }

export const CanAsk = createContext(false)

export const Exercise = memo(function Exercise({ message, notation, onTurn }: ExerciseProps) {
  const words = useWords()
  const { pose } = message
  const { exercise, guess, recall } = pose
  const { outcome, star, held, hints: hinted = 0 } = message.progress ?? {}
  const [attempt, setAttempt] = useState<Attempt>(() => savedAttempt(pose, message.progress))
  const [hints, setHints] = useState(hinted)
  const round = useRef(0)
  const { value, state } = attempt
  const slide = useMemo(() => slideOf(message.id, pose, attempt.value), [message.id, pose, round.current])
  const checker = checkerOf(exercise)
  const rtl = notation === "ar"

  const restart = (next: Attempt) => {
    round.current++
    setAttempt(next)
  }

  const picks = guess && exercise.kind === "quiz"

  const check = (given: any) => {
    tell({ type: "answered", id: message.id, value: given })
    if (guess) return setAttempt({ value: given, state: "given" })
    const right = checker.check(slide, given)
    buzz(right ? "right" : "wrong")
    setAttempt({ value: given, state: right || checksItself(exercise) ? "right" : "wrong" })
  }

  const answer = (given: any) => {
    if (state === "given") return
    if ((picks || checksItself(exercise)) && checker.isComplete(slide, given)) return check(given)
    setAttempt({ value: given, state: "open" })
    if (!["quiz", "numeric", "reach"].includes(exercise.kind)) tell({ type: "drafted", id: message.id, value: given })
  }

  const followScene = (scope: Record<string, any>) => {
    if (exercise.kind === "reach" && state === "open") answer(Object.fromEntries(Object.keys(reachStart(pose.scene)).map(name => [name, scope[name]])))
  }

  const hint = () => {
    setHints(hints + 1)
    tell({ type: "hinted", id: message.id })
  }

  const reveal = () => {
    restart({ value: shownAnswer(pose), state: "shown" })
    tell({ type: "revealed", id: message.id })
  }

  const complete = !!checker.isComplete(slide, value)
  const solved = state === "given" || state === "right" || state === "shown"
  const does = solved ? null : state === "wrong" ? "retry" : checksItself(exercise) ? null : "check"

  useEffect(() => {
    if (outcome && !solved) setAttempt(savedAttempt(pose, message.progress))
  }, [outcome])

  useEffect(() => {
    onTurn?.({ id: message.id, solved, does, ready: does !== "check" || complete, act: () => (does === "check" ? check(value) : restart(blank(pose))) })
  }, [onTurn, solved, does, complete, value])

  const left = exercise.hints?.length > hints && state !== "right" && state !== "shown"
  const body = (
    <>
      <Prose text={exercise.prompt} rtl={rtl} className="prompt" />
      <SlideView
        key={round.current}
        slide={slide}
        value={value}
        checked={state === "right" || state === "wrong" || state === "shown"}
        correct={state === "right" || (state === "shown" && checker.check(slide, value))}
        revealAnswer={state === "right" || state === "shown"}
        onChange={answer}
        onScopeChange={followScene}
        goalsMet={[]}
      />
      {exercise.hints?.slice(0, hints).map((hint: string, at: number) => (
        <Prose key={at} text={hint} rtl={rtl} className="note" />
      ))}
    </>
  )

  if (guess)
    return (
      <div className="exercise guess" dir={directionOf(exercise.prompt, rtl)}>
        {body}
        <footer>{!solved && <DidntClick message={message} />}</footer>
      </div>
    )

  return (
    <section className="exercise framed" dir={directionOf(exercise.prompt, rtl)}>
      <header>
        <span>{headingOf(pose, words)}</span>
        {(!recall || solved) && <span dir="auto">{exercise.skill}</span>}
      </header>
      {body}
      {state === "right" && <Learned star={star || held} text={star ? words.learned : held ? words.held : words.right} />}
      {state === "wrong" && !SAYS_SO.has(exercise.kind) && <p className="missed"><bdi>{words.notYet}</bdi></p>}
      <footer>
        {left && (
          <button className="ghost" onClick={hint}>
            {words.hint}
          </button>
        )}
        {solved ? (
          <button className="ghost" onClick={() => restart(blank(pose))}>
            {words.tryAgain}
          </button>
        ) : (
          <button className="ghost" onClick={reveal}>
            {words.showAnswer}
          </button>
        )}
        {!solved && <DidntClick message={message} />}
      </footer>
    </section>
  )
})

export function headingOf({ exercise, recall, probe, number, total }: Message["pose"], words: ReturnType<typeof useWords>) {
  if (recall) return words.earlier
  if (isExample(exercise)) return words.workedExample
  if (probe) return words.quickCheck
  return number && total ? words.exerciseOf(number, total) : words.exercise
}

export function DidntClick({ message }: { message: Message }) {
  const words = useWords()
  const offered = useContext(CanAsk) && !message.pose.recall && !message.progress?.outcome
  if (!offered) return null
  return (
    <button className="ghost" onClick={() => tell({ type: "didnt_click", id: message.id })}>
      {words.didntClick}
    </button>
  )
}

export const directionOf = (prompt: string, rtl: boolean) => {
  const lead = wordLead(prompt.replace(/\$[^$]*\$/g, ""))
  return lead > 0 || (lead === 0 && rtl) ? "rtl" : "ltr"
}

const STAR = "M12 1c1 7 4 10 11 11-7 1-10 4-11 11-1-7-4-10-11-11 7-1 10-4 11-11z"
const TICK = "M232.49,80.49l-128,128a12,12,0,0,1-17,0l-56-56a12,12,0,1,1,17-17L96,183,215.51,63.51a12,12,0,0,1,17,17Z"

export function Learned({ star, text }: { star?: boolean; text: string }) {
  return (
    <p className="learned">
      <svg viewBox={star ? "0 0 24 24" : "0 0 256 256"} aria-hidden="true">
        <path d={star ? STAR : TICK} />
      </svg>
      <bdi>{text}</bdi>
    </p>
  )
}
