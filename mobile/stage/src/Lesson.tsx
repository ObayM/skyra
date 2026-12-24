import { memo, startTransition, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type Ref } from "react"
import type { Notation, Step } from "./contract"
import { Message } from "./Message"
import { glide, hold, place } from "./motion"
import { useSettings } from "./Settings"
import { tell } from "./shell"
import { useSwipe } from "./swipe"
import { useWide } from "./wide"

export type LessonActions = { step(at: number): void }

type Props = { steps: Step[]; first: number; notation: Notation; title: string; actions: Ref<LessonActions> }

const FLICK = 0.35
const TURN = 0.33

export function Lesson({ steps, first, notation, title, actions }: Props) {
  const { language, motion } = useSettings()
  const area = useRef<HTMLDivElement>(null)
  const track = useRef<HTMLDivElement>(null)
  const at = useRef(first)
  const [near, setNear] = useState(first)
  const forward = language === "ar" ? 1 : -1
  const last = steps.length - 1

  const restOf = useCallback((step: number) => forward * step * area.current!.clientWidth, [forward])

  const turnTo = (step: number, from: number, speed = 0) => {
    at.current = step
    glide(track.current!, { from, to: restOf(step), speed, motion }).then(() => startTransition(() => setNear(at.current)))
  }

  useLayoutEffect(() => {
    at.current = first
    setNear(first)
    const watch = new ResizeObserver(() => place(track.current!, restOf(at.current)))
    watch.observe(area.current!)
    return () => watch.disconnect()
  }, [first, steps, restOf])

  useImperativeHandle(actions, () => ({
    step: step => {
      const beside = Math.abs(step - at.current) === 1
      const from = hold(track.current!)
      if (beside) return turnTo(step, from)
      setNear(step)
      turnTo(step, restOf(step))
    },
  }))

  useSwipe(area, {
    start: () => hold(track.current!),
    move: x => place(track.current!, withinEnds(x, restOf(0), restOf(last))),
    end: (x, speed, travel) => {
      const pull = (x - restOf(at.current)) / area.current!.clientWidth
      const flicked = Math.abs(speed) > FLICK && Math.sign(speed) === Math.sign(travel)
      const turn = flicked ? Math.sign(travel) : Math.abs(speed) <= FLICK && Math.abs(pull) > TURN ? Math.sign(pull) : 0
      const step = Math.max(0, Math.min(last, at.current + turn * forward))
      if (step !== at.current) tell({ type: "step", at: step })
      turnTo(step, withinEnds(x, restOf(0), restOf(last)), speed)
    },
    cancel: x => turnTo(at.current, withinEnds(x, restOf(0), restOf(last))),
  })

  return (
    <div ref={area} className="lesson">
      <div ref={track} className="track">
        {steps.map((step, index) =>
          Math.abs(index - near) <= 1 ? (
            <Page key={step.id} step={step} offset={-forward * index} notation={notation} title={index === 0 ? title : ""} whole={index === at.current} />
          ) : null,
        )}
      </div>
    </div>
  )
}

function withinEnds(x: number, one: number, other: number) {
  const [low, high] = [Math.min(one, other), Math.max(one, other)]
  const near = Math.max(low, Math.min(high, x))
  const over = x - near
  return near + Math.sign(over) * 72 * (1 - 1 / (Math.abs(over) / 160 + 1))
}

type PageProps = { step: Step; offset: number; notation: Notation; title: string; whole: boolean }

const Page = memo(function Page({ step, offset, notation, title, whole }: PageProps) {
  const [ready, setReady] = useState(whole ? step.messages.length : 1)
  const page = useRef<HTMLDivElement>(null)
  useWide(page)
  useEffect(() => {
    if (ready < step.messages.length) startTransition(() => setReady(ready + 1))
  }, [ready, step])
  return (
    <div ref={page} className="page" style={{ left: `${offset * 100}%` }}>
      <div className="column">
        {title && (
          <h1 className="title" dir="auto">
            {title}
          </h1>
        )}
        {step.messages.slice(0, ready).map(message => (
          <Message key={message.id} message={message} notation={notation} />
        ))}
      </div>
    </div>
  )
})
