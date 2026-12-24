import { useEffect, useRef, type RefObject } from "react"

const SLOP = 5
const TRAIL = 100
const PAUSE = 50

export type Swipe = {
  start(): number
  move(x: number): void
  end(x: number, speed: number, travel: number): void
  cancel(x: number): void
}

type Sample = { at: number; x: number }
type Held = { id: number; x: number; y: number; from: number | null; trail: Sample[] }

export function useSwipe(area: RefObject<HTMLElement | null>, swipe: Swipe) {
  const latest = useRef(swipe)
  latest.current = swipe
  useEffect(() => follow(area.current!, latest), [area])
}

export function follow(area: HTMLElement, swipe: RefObject<Swipe>) {
  let held: Held | null = null

  const down = (event: PointerEvent) => {
    if (held || !event.isPrimary || event.button || belongsToWidget(event.target as Element, area)) return
    held = { id: event.pointerId, x: event.clientX, y: event.clientY, from: null, trail: [{ at: event.timeStamp, x: event.clientX }] }
  }

  const move = (event: PointerEvent) => {
    if (event.pointerId !== held?.id) return
    const across = Math.abs(event.clientX - held.x)
    const along = Math.abs(event.clientY - held.y)
    if (held.from === null) {
      if (Math.max(across, along) < SLOP) return
      if (along > across) {
        held = null
        return
      }
      held.from = swipe.current.start()
      held.x += Math.sign(event.clientX - held.x) * SLOP
      area.setPointerCapture(event.pointerId)
    }
    held.trail.push({ at: event.timeStamp, x: event.clientX })
    swipe.current.move(held.from + event.clientX - held.x)
  }

  const up = (event: PointerEvent) => {
    if (event.pointerId !== held?.id) return
    const { from, x, trail } = held
    held = null
    if (from === null) return
    const travel = trail.at(-1)!.x - x
    if (event.type === "pointerup") swipe.current.end(from + travel, speedOf(trail, event.timeStamp), travel)
    else swipe.current.cancel(from + travel)
  }

  // Chrome otherwise ends the swipe in an unseen fling that swallows the next tap
  const claim = (event: TouchEvent) => {
    if (held && held.from !== null && event.cancelable) event.preventDefault()
  }

  const listeners = { pointerdown: down, pointermove: move, pointerup: up, pointercancel: up, touchmove: claim }
  const each = (act: (name: string, listener: EventListener) => void) =>
    Object.entries(listeners).forEach(([name, listener]) => act(name, listener as EventListener))
  each((name, listener) => area.addEventListener(name, listener, { passive: false }))
  return () => each((name, listener) => area.removeEventListener(name, listener))
}

function speedOf(trail: Sample[], now: number) {
  const last = trail.at(-1)!
  const first = trail.find(sample => last.at - sample.at <= TRAIL)!
  return now - last.at > PAUSE || first === last ? 0 : (last.x - first.x) / Math.max(1, last.at - first.at)
}

function belongsToWidget(target: Element, area: Element) {
  for (let element: Element | null = target; element && element !== area; element = element.parentElement) {
    if (element.matches("input, textarea, .look-card") || getComputedStyle(element).touchAction === "none") return true
  }
  return false
}
