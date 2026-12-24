const EASE = "cubic-bezier(0.22, 0.8, 0.3, 1)"
const LONGEST = 240
const SHORTEST = 120

const shift = (x: number) => `translate3d(${x}px, 0, 0)`

export function place(element: HTMLElement, x: number) {
  element.style.transform = shift(x)
}

export function hold(element: HTMLElement) {
  const { m41 } = new DOMMatrix(getComputedStyle(element).transform)
  element.getAnimations().forEach(animation => animation.cancel())
  place(element, m41)
  return m41
}

type Glide = { from: number; to: number; speed?: number; motion: boolean; fade?: boolean }

export function glide(element: HTMLElement, { from, to, speed = 0, motion, fade }: Glide) {
  place(element, to)
  if (!motion || from === to) return Promise.resolve()
  const duration = Math.max(SHORTEST, Math.min(LONGEST, (3 * Math.abs(to - from)) / Math.max(Math.abs(speed), 1)))
  const frames = [{ transform: shift(from), opacity: 1 }, { transform: shift(to), opacity: fade ? 0 : 1 }]
  return element.animate(frames, { duration, easing: EASE }).finished.then(noop, noop)
}

const noop = () => {}
