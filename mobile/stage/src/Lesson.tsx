import { memo, startTransition, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type Ref } from "react"
import type { Notation, Press, Step, Tail as Ending } from "./contract"
import { CanAsk, type Turn } from "./Exercise"
import { Message } from "./Message"
import { useSettings } from "./Settings"
import { tell } from "./shell"
import { useWide } from "./wide"

export type LessonActions = { press(): void; go(at: number): void }

type Props = { steps: Step[]; first: number; notation: Notation; title: string; tail?: Ending; canAsk?: boolean; actions: Ref<LessonActions> }

const PEEK = 76
const ROOM = 24

export function Lesson({ steps, first, notation, title, tail, canAsk = false, actions }: Props) {
  const { motion } = useSettings()
  const area = useRef<HTMLDivElement>(null)
  const [at, setAt] = useState(first)
  const [from, setFrom] = useState(Math.max(0, first - 1))
  const [turns, setTurns] = useState<Record<string, Turn>>({})
  const [away, setAway] = useState(false)
  const opened = useRef(false)
  const pinned = useRef(true)
  const following = useRef(false)
  useWide(area)

  const hear = useCallback((turn: Turn) => setTurns(known => ({ ...known, [turn.id]: turn })), [])
  const turnOf = (step: Step) => turns[step.messages.at(-1)?.id ?? ""]
  const turn = turnOf(steps[at])
  const left = at === steps.length - 1 && !turn?.does ? leftOpen() : undefined
  const press = pressNow()

  function leftOpen() {
    const before = steps.findLastIndex((step, index) => index <= at && step.messages.at(-1)?.role === "exercise")
    const open = steps[before] && turnOf(steps[before])
    return before < at && open?.does ? { ...open, step: before } : undefined
  }

  function pressNow(): Press {
    if (away) return left ? { does: left.does!, ready: left.ready } : { does: "return", ready: true }
    if (turn?.does) return { does: turn.does, ready: turn.ready }
    if (left) return { does: "exercise", ready: true }
    return { does: at === steps.length - 1 ? "done" : "next", ready: true }
  }

  const beatAt = (index: number) => area.current!.querySelectorAll<HTMLElement>(".beat")[index - from]!
  const now = () => area.current!.querySelector<HTMLElement>(".beat[data-now]")!
  const restOf = (beat: HTMLElement) => (at ? beat.offsetTop - PEEK : 0)
  const goTo = (top: number, smooth = motion) => area.current!.scrollTo({ top, behavior: smooth ? "smooth" : "instant" })

  useLayoutEffect(() => {
    goTo(restOf(now()), opened.current && motion)
    opened.current = true
  }, [at])

  useEffect(() => {
    const watch = new ResizeObserver(() => {
      if (pinned.current) goTo(restOf(now()), false)
      else if (following.current) showEnd()
    })
    watch.observe(area.current!.firstElementChild!)
    return () => watch.disconnect()
  }, [])

  useEffect(() => {
    if (from) startTransition(() => setFrom(from - 1))
  }, [from])

  useEffect(() => tell({ type: "button", ...press }), [press.does, press.ready])

  function showEnd() {
    const end = now().querySelector(".tail") ?? now().querySelector(".reply")
    if (!end) return
    const below = end.getBoundingClientRect().bottom + ROOM - area.current!.getBoundingClientRect().bottom
    if (below > 0) goTo(area.current!.scrollTop + below)
  }

  useEffect(() => {
    if (!turn?.solved) return
    following.current = true
    showEnd()
  }, [turn?.solved])

  const move = (to: number) => {
    pinned.current = following.current = false
    setAt(to)
  }

  useImperativeHandle(actions, () => ({
    go: move,
    press() {
      pinned.current = false
      if (away && left) return left.act()
      if (!turn?.does && !away && left) return goTo(restOf(beatAt(left.step)))
      if (away) return goTo(restOf(now()))
      if (turn?.does) return turn.act()
      if (at === steps.length - 1) return
      move(at + 1)
      tell({ type: "step", at: at + 1 })
    },
  }))

  const scrolled = () => setAway(restOf(now()) - area.current!.scrollTop > area.current!.clientHeight / 3)

  return (
    <div ref={area} className="lesson" onScroll={scrolled} onPointerDown={() => (pinned.current = following.current = false)}>
      <div>
        {from === 0 && (
          <h1 className="title" dir="auto">
            {title}
          </h1>
        )}
        <CanAsk value={canAsk}>
          {steps.slice(from, at + 1).map((step, index) => (
            <Beat key={step.id} step={step} notation={notation} now={from + index === at} replied={from + index < at || !!turnOf(step)?.solved} tail={tail?.at === from + index ? tail : undefined} onTurn={hear} />
          ))}
        </CanAsk>
      </div>
    </div>
  )
}

type BeatProps = { step: Step; notation: Notation; now: boolean; replied: boolean; tail?: Ending; onTurn(turn: Turn): void }

const Beat = memo(function Beat({ step, notation, now, replied, tail, onTurn }: BeatProps) {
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
      {tail && <Tail {...tail} />}
    </section>
  )
})

function Tail({ says, busy, held }: Ending) {
  return (
    <div className="tail">
      {held.map((text, at) => (
        <p key={at} className="bubble" dir="auto">
          {text}
        </p>
      ))}
      {says && (
        <p className="says" data-busy={busy || undefined} role="status" dir="auto">
          {says}
        </p>
      )}
    </div>
  )
}
