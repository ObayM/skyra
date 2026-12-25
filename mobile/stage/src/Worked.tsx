import { LocaleProvider } from "limn/components/i18n/LocaleProvider"
import Ladder from "limn/components/lesson/Worked"
import { MathNotationProvider } from "limn/engine/artex/context"
import { memo, useEffect, useMemo, useRef, useState } from "react"
import { emptyPlacement, isExample, placementDone, solution, trayOrder, workedAt, workedStep } from "../../../app/answers.mjs"
import { DidntClick, directionOf, headingOf, Learned, type ExerciseProps } from "./Exercise"
import { Figure } from "./Figure"
import { Prose } from "./Prose"
import { useSettings } from "./Settings"
import { buzz, tell } from "./shell"
import { useWords } from "./words"

type Line = { tex: string; why?: string }
type Step = Line & { options?: Line[]; correct?: number }

export const Worked = memo(function Worked({ message, notation, onTurn }: ExerciseProps) {
  const words = useWords()
  const { motion } = useSettings()
  const { exercise, scene } = message.pose
  const { outcome, draft } = message.progress ?? {}
  const [value, setValue] = useState<number[][]>(() => (outcome ? solution(exercise) : (draft ?? emptyPlacement(exercise))))
  const [ended, setEnded] = useState<string>(outcome ?? "")
  const card = useRef<HTMLElement>(null)
  const seen = useRef(value)
  const orders = useMemo<number[][]>(() => trayOrder(exercise), [exercise])
  const example = isExample(exercise)
  const dir = directionOf(exercise.prompt, notation === "ar")
  const rtl = dir === "rtl"
  const steps: Step[] = exercise.steps
  const at = workedAt(exercise, value)
  const step = steps[at]
  const picks = value[at] ?? []
  const wrong = step?.options?.[picks.at(-1)!]
  const does = ended || !example ? null : step ? "step" : "read"

  const go = (pick?: number) => {
    const next = workedStep(exercise, value, pick)
    setValue(next)
    tell({ type: "drafted", id: message.id, value: next })
    if (example) return
    buzz(pick === step!.correct ? "right" : "wrong")
    if (placementDone(exercise, next)) setEnded("right")
  }

  const finish = () => {
    setEnded("read")
    tell({ type: "answered", id: message.id, value })
  }

  const reveal = () => {
    setValue(solution(exercise))
    setEnded("asked_for_answer")
    tell({ type: "revealed", id: message.id })
  }

  const again = () => {
    setValue(emptyPlacement(exercise))
    setEnded("")
  }

  useEffect(() => {
    if (!outcome || ended) return
    setValue(solution(exercise))
    setEnded(outcome)
  }, [outcome])

  useEffect(() => {
    onTurn?.({ id: message.id, solved: !!ended, does, ready: true, act: () => (does === "read" ? finish() : go()) })
  }, [onTurn, ended, does, value])

  useEffect(() => {
    const end = [...card.current!.children].findLast(part => part.clientHeight)!
    if (seen.current !== value) end.scrollIntoView({ block: "nearest", behavior: motion ? "smooth" : "instant" })
    seen.current = value
  }, [value])

  return (
    <section ref={card} className="exercise framed worked" dir={dir}>
      <header>
        <span>{headingOf(message.pose, words)}</span>
        <span dir="auto">{exercise.skill}</span>
      </header>
      <Prose text={exercise.prompt} rtl={rtl} className="prompt" />
      {scene && <Figure about={`scene of ${message.id}`} scene={scene} notation={notation} />}
      <LocaleProvider lang={rtl ? "ar" : "en"}>
        <MathNotationProvider notation={notation}>
          <Ladder worked={{ steps: steps.slice(0, at) }} reveal={at} />
        </MathNotationProvider>
      </LocaleProvider>
      {step?.options && (
        <div className="choices" role="group" aria-label={words.whatNext}>
          <p>{words.whatNext}</p>
          {orders[at]!.map(pick => (
            <button key={pick} disabled={picks.includes(pick)} onClick={() => go(pick)}>
              <Prose text={`$$${step.options![pick]!.tex}$$`} rtl={rtl} />
            </button>
          ))}
          {wrong && <Prose text={wrong.why || words.notYet} rtl={rtl} className="note wrong" />}
        </div>
      )}
      {!step && exercise.text && <Prose text={exercise.text} rtl={rtl} />}
      {ended && !example && ended !== "asked_for_answer" && <Learned text={words.right} />}
      <footer>
        {!example && (
          <button className="ghost" onClick={ended ? again : reveal}>
            {ended ? words.tryAgain : words.showAnswer}
          </button>
        )}
        {!ended && <DidntClick message={message} />}
      </footer>
    </section>
  )
})
