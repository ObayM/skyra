import { memo, startTransition, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type Ref } from "react"
import type { Notation, Press, Step } from "./contract"
import type { Turn } from "./Exercise"
import { Message } from "./Message"
import { useSettings } from "./Settings"
import { tell } from "./shell"
import { useWide } from "./wide"

export type LessonActions = { press(): void }

type Props = { steps: Step[]; first: number; notation: Notation; title: string; actions: Ref<LessonActions> }

const PEEK = 76
const ROOM = 24

export function Lesson({ steps, first, notation, title, actions }: Props) {
  const { motion } = useSettings()
  const area = useRef<HTMLDivElement>(null)
  const [at, setAt] = useState(first)
  const [from, setFrom] = useState(Math.max(0, first - 1))
  const [turns, setTurns] = useState<Record<string, Turn>>({})
  const [away, setAway] = useState(false)
  const opened = useRef(false)
  const pinned = useRef(true)
  useWide(area)

  const hear = useCallback((turn: Turn) => setTurns(known => ({ ...known, [turn.id]: turn })), [])
  const turnOf = (step: Step) => turns[step.messages.at(-1)!.id]
  const turn = turnOf(steps[at])
  const press: Press = away ? { does: "return", ready: true } : turn?.does ? { does: turn.does, ready: turn.ready } : { does: at === steps.length - 1 ? "done" : "next", ready: true }

  const now = () => area.current!.querySelector<HTMLElement>(".beat[data-now]")!
  const restOf = (beat: HTMLElement) => (at ? beat.offsetTop - PEEK : 0)
  const goTo = (top: number, smooth = motion) => area.current!.scrollTo({ top, behavior: smooth ? "smooth" : "instant" })

  useLayoutEffect(() => {
    goTo(restOf(now()), opened.current && motion)
    opened.current = true
  }, [at])

  useEffect(() => {
    const watch = new ResizeObserver(() => pinned.current && goTo(restOf(now()), false))
    watch.observe(area.current!.firstElementChild!)
    return () => watch.disconnect()
  }, [])

  useEffect(() => {
    if (from) startTransition(() => setFrom(from - 1))
  }, [from])

  useEffect(() => tell({ type: "button", ...press }), [press.does, press.ready])

  useEffect(() => {
    const reply = now().querySelector(".reply")
    if (!reply || !turn?.solved) return
    const below = reply.getBoundingClientRect().bottom + ROOM - area.current!.getBoundingClientRect().bottom
    if (below > 0) goTo(area.current!.scrollTop + below)
  }, [turn?.solved])

  useImperativeHandle(actions, () => ({
    press() {
      pinned.current = false
      if (away) return goTo(restOf(now()))
      if (turn?.does) return turn.act()
      if (at === steps.length - 1) return
      setAt(at + 1)
      tell({ type: "step", at: at + 1 })
    },
  }))

  const scrolled = () => setAway(restOf(now()) - area.current!.scrollTop > area.current!.clientHeight / 3)

  return (
    <div ref={area} className="lesson" onScroll={scrolled} onPointerDown={() => (pinned.current = false)}>
      <div>
        {from === 0 && (
          <h1 className="title" dir="auto">
            {title}
          </h1>
        )}
        {steps.slice(from, at + 1).map((step, index) => (
          <Beat key={step.id} step={step} notation={notation} now={from + index === at} replied={from + index < at || !!turnOf(step)?.solved} onTurn={hear} />
        ))}
      </div>
    </div>
  )
}

type BeatProps = { step: Step; notation: Notation; now: boolean; replied: boolean; onTurn(turn: Turn): void }

const Beat = memo(function Beat({ step, notation, now, replied, onTurn }: BeatProps) {
  return (
    <section className="beat" data-now={now || undefined}>
      {step.messages.map(message => (
        <Message key={message.id} message={message} notation={notation} onTurn={onTurn} />
      ))}
      {step.reply && replied && (
        <div className="reply">
          <Message message={step.reply} notation={notation} />
        </div>
      )}
    </section>
  )
})
