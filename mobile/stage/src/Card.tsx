import type { SceneIR } from "limn/engine/ir/types"
import { memo, useLayoutEffect, useRef, type MouseEvent, type RefObject } from "react"
import type { Face, Notation } from "./contract"
import type { Slot } from "./deck"
import { Figure } from "./Figure"
import { glide } from "./motion"
import { Prose } from "./Prose"
import { Notated, useSettings } from "./Settings"
import { useWide } from "./wide"

export type Role = "now" | "next" | "gone"

type Props = { slot: Slot; role: Role; onFlip(): void; onGone(key: number): void }

const CENTRED_LINES = 3
const PRESSABLE = "button, a, input, label, [role=button], [role=slider], [role=switch], .look-handle, .look-tap, .look-controls, .look-steps"

export const Card = memo(function Card({ slot, role, onFlip, onGone }: Props) {
  const card = useRef<HTMLDivElement>(null)
  const { face, flipped } = slot
  useWide(card)
  useArrival(card, role)
  useReveal(card, flipped, role)
  useDeparture(card, slot, onGone)

  const tap = (event: MouseEvent) => {
    if (!(event.target as Element).closest(PRESSABLE)) onFlip()
  }

  return (
    <Notated notation={face.notation} maths={`${face.front}\n${face.back}`}>
      <div ref={card} className="card" data-role={role} data-flipped={flipped || undefined} aria-hidden={role !== "now"} onClick={tap}>
        <div className="card-column">
          <Side id={face.id} name="front" text={face.front} scene={face.frontScene} picture={face.frontPicture} notation={face.notation} />
          <div className="answer">
            <div className="answer-column">
              <hr />
              <Side id={face.id} name="back" text={face.back} scene={face.backScene} picture={face.backPicture} notation={face.notation} />
              <p className="source" dir="auto">
                {face.source}
              </p>
            </div>
          </div>
        </div>
      </div>
    </Notated>
  )
})

type SideProps = { id: string; name: string; text: string; scene?: SceneIR; picture?: string; notation: Notation }

const Side = memo(function Side({ id, name, text, scene, picture, notation }: SideProps) {
  const side = useRef<HTMLDivElement>(null)
  useCentring(side, text)
  return (
    <div ref={side} className={`side ${name}`}>
      {text && <Prose text={text} rtl={notation === "ar"} />}
      {scene && <Figure about={`card ${id}`} scene={scene} notation={notation} />}
      {picture && <img src={picture} alt="" draggable={false} />}
    </div>
  )
})

function useCentring(side: RefObject<HTMLElement | null>, text: string) {
  const { scale } = useSettings()
  useLayoutEffect(() => {
    const element = side.current!
    const settle = () => element.toggleAttribute("data-centred", isShort(element.querySelector(".prose")))
    const watch = new ResizeObserver(settle)
    watch.observe(element)
    return () => watch.disconnect()
  }, [side, text, scale])
}

function isShort(prose: Element | null) {
  const blocks = [...(prose?.children ?? [])]
  if (!blocks.every(block => block.matches("p, .display"))) return false
  const line = blocks.length ? parseFloat(getComputedStyle(blocks[0]).lineHeight) : 1
  return blocks.reduce((lines, block) => lines + Math.floor(block.clientHeight / line + 0.3), 0) <= CENTRED_LINES
}

function useArrival(card: RefObject<HTMLElement | null>, role: Role) {
  const { motion } = useSettings()
  useLayoutEffect(() => {
    if (role === "now" && motion) card.current!.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 140, easing: "ease-out" })
  }, [card, role, motion])
}

function useReveal(card: RefObject<HTMLElement | null>, flipped: boolean, role: Role) {
  const { motion } = useSettings()
  const seen = useRef(false)
  useLayoutEffect(() => {
    const animated = seen.current && motion
    seen.current = true
    if (!flipped || role !== "now") return
    const answer = card.current!.querySelector<HTMLElement>(".answer")!
    if (animated) answer.animate([{ opacity: 0, transform: "translateY(8px)" }, { opacity: 1, transform: "none" }], { duration: 180, easing: "ease-out" })
    bringUp(card.current!, answer, animated)
  }, [flipped])
}

function bringUp(card: HTMLElement, answer: HTMLElement, animated: boolean) {
  const top = answer.offsetTop - card.scrollTop
  if (top > card.clientHeight * 0.7) card.scrollTo({ top: answer.offsetTop - card.clientHeight * 0.3, behavior: animated ? "smooth" : "instant" })
}

function useDeparture(card: RefObject<HTMLElement | null>, { key, thrown }: Slot, onGone: (key: number) => void) {
  const { motion } = useSettings()
  useLayoutEffect(() => {
    if (!thrown) return
    const element = card.current!
    const { grade, from, speed } = thrown
    glide(element, { from, to: (grade === 1 ? -1 : 1) * element.clientWidth, speed, motion, fade: true }).then(() => onGone(key))
  }, [thrown])
}
