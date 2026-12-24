export type Point = { x: number; y: number }
export type Shaped = Point & { kind: number }
type Next = () => number

export const areaWidth = 252
export const areaHeight = 92

export const keyOf = (skill: string) => skill.trim().toLowerCase().replace(/\s+/g, " ")

export function hash(text: string) {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

export function random(seed: number): Next {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function fits(x: number, y: number, placed: Point[], gap: number) {
  if (x < 0 || y < 0 || x > areaWidth || y > areaHeight) return false
  if ((x < 90 && y < 36) || (x > 218 && y < 38)) return false
  return placed.every(p => Math.hypot(p.x - x, p.y - y) >= gap)
}

const room = (x: number, y: number, placed: Point[]) => placed.reduce((least, p) => Math.min(least, Math.hypot(p.x - x, p.y - y)), 60)

function turnsBack(placed: Point[], x: number, y: number) {
  const last = placed[placed.length - 1]
  const before = placed[placed.length - 2]
  if (!before) return false
  const ax = last.x - before.x
  const ay = last.y - before.y
  const bx = x - last.x
  const by = y - last.y
  return (ax * bx + ay * by) / Math.hypot(ax, ay) / Math.hypot(bx, by) < -0.3
}

const side = (a: Point, b: Point, c: Point) => Math.sign((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x))

function crosses(from: Point, to: Point, placed: Point[]) {
  for (let i = 1; i < placed.length - 1; i++) {
    const a = placed[i - 1]
    const b = placed[i]
    if (side(from, to, a) !== side(from, to, b) && side(a, b, from) !== side(a, b, to)) return true
  }
  return false
}

function roomiest(next: Next, last: Point, placed: Point[]) {
  let best: (Point & { space: number }) | null = null
  for (let i = 0; i < 24; i++) {
    const angle = next() * 2 * Math.PI
    const reach = 26 + next() * 30
    const x = last.x + Math.cos(angle) * reach
    const y = last.y + Math.sin(angle) * reach * 0.7
    const space = room(x, y, placed)
    if (fits(x, y, placed, 16) && !turnsBack(placed, x, y) && !crosses(last, { x, y }, placed) && (!best || space > best.space)) best = { x, y, space }
  }
  return best
}

function closest(next: Next, last: Point, placed: Point[], crowded: boolean) {
  let best: (Point & { reach: number }) | null = null
  for (let i = 0; i < 120; i++) {
    const x = next() * areaWidth
    const y = next() * areaHeight
    const reach = Math.hypot(x - last.x, y - last.y)
    if (fits(x, y, placed, crowded ? 8 : 16) && (crowded || !crosses(last, { x, y }, placed)) && (!best || reach < best.reach)) best = { x, y, reach }
  }
  return best
}

function spot(next: Next, placed: Point[]): Point {
  const last = placed[placed.length - 1]
  if (!last) return { x: 10 + next() * 70, y: 50 + next() * 38 }
  return roomiest(next, last, placed) ?? closest(next, last, placed, false) ?? closest(next, last, placed, true) ?? { x: next() * areaWidth, y: 40 + next() * (areaHeight - 40) }
}

export function shape(skills: string[]): Shaped[] {
  const placed: Shaped[] = []
  for (const skill of skills) {
    const next = random(hash(keyOf(skill)))
    const roll = next()
    const { x, y } = spot(next, placed)
    placed.push({ x, y, kind: roll < 0.12 ? 3 : roll < 0.5 ? 2 : 1 })
  }
  return placed
}
