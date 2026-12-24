import { startTransition, useCallback, useEffect, useImperativeHandle, useRef, useState, type Ref } from "react"
import { Card } from "./Card"
import type { Face, Grade } from "./contract"
import { deal, emptyDeck, flip, forget, go, leave, show, type Deck, type Slot } from "./deck"
import { glide, hold, place } from "./motion"
import { useSettings } from "./Settings"
import { buzz, tell } from "./shell"
import { useSwipe } from "./swipe"
import { useWords } from "./words"

export type ReviewActions = {
  show(cards: Face[], at: number, flipped?: boolean, still?: boolean): void
  go(cards: Face[], at: number, flipped?: boolean): void
  flip(): void
  grade(grade: Grade): void
}

const AGAIN = 1
const GOOD = 3
const FLICK = 0.4
const STIFF = 28

export function Review({ actions }: { actions: Ref<ReviewActions> }) {
  const [deck, setDeck] = useState<Deck>(emptyDeck)
  const latest = useRef(deck)
  const area = useRef<HTMLDivElement>(null)
  const still = useRef(false)
  const { motion } = useSettings()
  const verdict = useVerdict(area)

  const change = useCallback((next: Deck) => {
    latest.current = next
    setDeck(next)
  }, [])

  const turn = useCallback(() => {
    const { now } = latest.current
    if (!now || now.flipped) return
    change(flip(latest.current))
    tell({ type: "flipped", id: now.face.id })
  }, [change])

  const throwCard = useCallback((grade: Grade, from: number, speed: number) => change(leave(latest.current, { grade, from, speed })), [change])
  const forgetCard = useCallback((key: number) => change(forget(latest.current, key)), [change])
  const card = () => area.current!.querySelector<HTMLElement>("[data-role=now]")

  useEffect(() => {
    if (deck.now && !deck.next && deck.cards[deck.now.at + 1]) startTransition(() => change(deal(latest.current)))
  }, [deck, change])

  useImperativeHandle(actions, () => ({
    show: (cards, at, flipped, stays = false) => {
      still.current = stays
      change(show(latest.current, cards, at, flipped))
    },
    go: (cards, at, flipped) => change(go(latest.current, cards, at, flipped)),
    flip: turn,
    grade: grade => {
      const element = card()
      if (element) throwCard(grade, hold(element), 0)
    },
  }))

  const loose = () => !still.current && latest.current.now?.flipped

  const settle = (x: number, speed = 0) => {
    verdict.hide()
    const element = card()
    if (element) glide(element, { from: x, to: 0, speed, motion })
  }

  useSwipe(area, {
    start: () => {
      const element = card()
      return element ? hold(element) : 0
    },
    move: x => {
      const element = card()
      if (!element) return
      place(element, loose() ? x : stiff(x))
      if (loose()) verdict.follow(x)
    },
    end: (x, speed) => {
      const { now } = latest.current
      if (!now) return
      if (!loose()) return settle(stiff(x))
      const side = verdict.of(x, speed)
      if (!side) return settle(x, speed)
      verdict.hide()
      const grade = side < 0 ? AGAIN : GOOD
      tell({ type: "graded", id: now.face.id, grade })
      throwCard(grade, x, speed)
    },
    cancel: x => settle(loose() ? x : stiff(x)),
  })

  return (
    <div ref={area} className="review">
      <Verdicts />
      {slotsOf(deck).map(([role, slot]) => (
        <Card key={slot.key} slot={slot} role={role} onFlip={turn} onGone={forgetCard} />
      ))}
    </div>
  )
}

const stiff = (x: number) => Math.sign(x) * STIFF * (1 - 1 / (Math.abs(x) / 90 + 1))

function slotsOf({ gone, now, next }: Deck) {
  const slots = [...gone.map(slot => ["gone", slot] as const), now && (["now", now] as const), next && (["next", next] as const)]
  return slots.filter(entry => entry !== null).sort(([, one], [, other]) => one.key - other.key) as ["gone" | "now" | "next", Slot][]
}

function Verdicts() {
  const { again, good } = useWords()
  return (
    <>
      <span className="verdict" aria-hidden data-side="left">
        {again}
      </span>
      <span className="verdict" aria-hidden data-side="right">
        {good}
      </span>
    </>
  )
}

function useVerdict(area: React.RefObject<HTMLDivElement | null>) {
  const sure = useRef(0)
  const limit = () => Math.min(area.current!.clientWidth * 0.32, 160)
  const word = (side: number) => area.current!.querySelector<HTMLElement>(`.verdict[data-side=${side < 0 ? "left" : "right"}]`)!

  const paint = (side: number, opacity: number, certain: boolean) => {
    word(side).style.opacity = String(opacity)
    word(side).toggleAttribute("data-sure", certain)
  }

  return {
    follow(x: number) {
      const side = Math.sign(x) || 1
      const far = Math.abs(x) / limit()
      const now = far >= 1 ? side : 0
      if (now && now !== sure.current) buzz("tick")
      sure.current = now
      paint(side, Math.max(0, Math.min(1, (far - 0.3) / 0.6)), now !== 0)
      paint(-side, 0, false)
    },
    hide() {
      sure.current = 0
      paint(-1, 0, false)
      paint(1, 0, false)
    },
    of(x: number, speed: number) {
      const flicked = Math.abs(speed) > FLICK
      if (flicked && Math.sign(speed) !== Math.sign(x)) return 0
      return Math.abs(x) >= limit() || (flicked && Math.abs(x) > 16) ? Math.sign(x) : 0
    },
  }
}
