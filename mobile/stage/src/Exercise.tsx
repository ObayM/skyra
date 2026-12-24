import SlideView from "limn/components/lesson/SlideView"
import { reachStart } from "limn/engine/checks/reach"
import { memo, useMemo, useRef, useState } from "react"
import { blank, checkerOf, checksItself, savedAttempt, shownAnswer, slideOf, type Attempt } from "./attempt"
import { wordLead } from "./clean"
import type { Message, Notation } from "./contract"
import { Prose } from "./Prose"
import { buzz } from "./shell"
import { useWords } from "./words"

const SAYS_SO = new Set(["numeric", "name", "configuration", "hotspot", "sketch"])

export const Exercise = memo(function Exercise({ message, notation }: { message: Message; notation: Notation }) {
  const words = useWords()
  const { pose } = message
  const { exercise, guess, number, total } = pose
  const [attempt, setAttempt] = useState<Attempt>(() => savedAttempt(pose, message.progress))
  const [hints, setHints] = useState(0)
  const round = useRef(0)
  const { value, state } = attempt
  const slide = useMemo(() => slideOf(message.id, pose, attempt.value), [message.id, pose, round.current])
  const checker = checkerOf(exercise)
  const rtl = notation === "ar"

  const restart = (next: Attempt) => {
    round.current++
    setAttempt(next)
  }

  const check = (given: any) => {
    const right = checker.check(slide, given)
    buzz(right ? "right" : "wrong")
    setAttempt({ value: given, state: right || checksItself(exercise) ? "right" : "wrong" })
  }

  const answer = (given: any) => {
    if (checksItself(exercise) && checker.isComplete(slide, given)) check(given)
    else setAttempt({ value: given, state: "open" })
  }

  const followScene = (scope: Record<string, any>) => {
    if (exercise.kind === "reach" && state === "open") answer(Object.fromEntries(Object.keys(reachStart(pose.scene)).map(name => [name, scope[name]])))
  }

  const left = exercise.hints?.length > hints && state !== "right" && state !== "shown"
  const body = (
    <>
      <Prose text={exercise.prompt} rtl={rtl} className="prompt" />
      <SlideView
        key={round.current}
        slide={slide}
        value={value}
        checked={state !== "open"}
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
      </div>
    )

  return (
    <section className="exercise framed" dir={directionOf(exercise.prompt, rtl)}>
      <header>
        <span>{number && total ? words.exerciseOf(number, total) : words.exercise}</span>
        <span dir="auto">{exercise.skill}</span>
      </header>
      {body}
      {state === "right" && <Learned star={attempt.learned} text={attempt.learned ? words.learned : words.right} />}
      {state === "wrong" && !SAYS_SO.has(exercise.kind) && <p className="missed">{words.notYet}</p>}
      <footer>
        {state === "open" && !checksItself(exercise) && (
          <button className="main" disabled={!checker.isComplete(slide, value)} onClick={() => check(value)}>
            {words.check}
          </button>
        )}
        {state !== "open" && (
          <button className={state === "wrong" ? "main" : "second"} onClick={() => restart(blank(pose))}>
            {words.tryAgain}
          </button>
        )}
        {left && (
          <button className="ghost" onClick={() => setHints(hints + 1)}>
            {words.hint}
          </button>
        )}
        {state === "wrong" && (
          <button className="ghost" onClick={() => restart({ value: shownAnswer(pose), state: "shown" })}>
            {words.showAnswer}
          </button>
        )}
      </footer>
    </section>
  )
})

const directionOf = (prompt: string, rtl: boolean) => {
  const lead = wordLead(prompt.replace(/\$[^$]*\$/g, ""))
  return lead > 0 || (lead === 0 && rtl) ? "rtl" : "ltr"
}

const STAR = "M12 1c1 7 4 10 11 11-7 1-10 4-11 11-1-7-4-10-11-11 7-1 10-4 11-11z"
const TICK = "M232.49,80.49l-128,128a12,12,0,0,1-17,0l-56-56a12,12,0,1,1,17-17L96,183,215.51,63.51a12,12,0,0,1,17,17Z"

function Learned({ star, text }: { star?: boolean; text: string }) {
  return (
    <p className="learned">
      <svg viewBox={star ? "0 0 24 24" : "0 0 256 256"} aria-hidden="true">
        <path d={star ? STAR : TICK} />
      </svg>
      {text}
    </p>
  )
}
