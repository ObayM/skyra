import { hash, random } from "./shape"
import type { Group, SkyLesson, SkyStar } from "./groups"

export type Box = { x: number; y: number; w: number; h: number }
export type LessonBox = Box & { group: string; lesson: SkyLesson }
export type ExtraBox = Box & { kind: number; star: SkyStar | null }
export type NameBox = Box & { group: string; text: string }
export type Arranged = { width: number; height: number; lessons: LessonBox[]; extras: ExtraBox[]; names: NameBox[] }

type Cluster = { id: string; boxes: LessonBox[]; extras: ExtraBox[]; name: NameBox; bounds: Box }

export const laptop = { width: 1085, height: 500 }

function overlaps(box: Box, boxes: Box[], gap: number) {
  const left = box.x - gap
  const top = box.y - gap
  const right = box.x + box.w + gap
  const bottom = box.y + box.h + gap
  for (const b of boxes) if (left < b.x + b.w && b.x < right && top < b.y + b.h && b.y < bottom) return true
  return false
}

export function boundsOf(boxes: Box[]): Box {
  let left = Infinity
  let top = Infinity
  let right = -Infinity
  let bottom = -Infinity
  for (const { x, y, w, h } of boxes) {
    left = Math.min(left, x)
    top = Math.min(top, y)
    right = Math.max(right, x + w)
    bottom = Math.max(bottom, y + h)
  }
  return { x: left, y: top, w: right - left, h: bottom - top }
}

function pack(group: Group, size: number) {
  const turn = random(hash(group.id || "free study"))() * 2 * Math.PI
  const boxes: LessonBox[] = []
  for (const lesson of group.lessons) {
    const w = size * Math.min(1, 0.4 + 0.075 * lesson.stars.length)
    const h = Math.max(32, w * 0.42)
    for (let t = 0; t < 3000; t++) {
      const angle = turn + t * 0.45
      const box = { group: group.id, lesson, x: Math.cos(angle) * t * 2.4 - w / 2, y: Math.sin(angle) * t - h / 2, w, h }
      if (!overlaps(box, boxes, size * 0.1)) {
        boxes.push(box)
        break
      }
    }
  }
  return boxes
}

function scatter(star: SkyStar, core: Box, taken: Box[], spread: (attempt: number) => number, attempts: number): ExtraBox | null {
  const roll = random(hash(star.skill))
  for (let i = 0; i < attempts; i++) {
    const angle = roll() * 2 * Math.PI
    const out = 8 + roll() * spread(i)
    const x = core.x + core.w / 2 + Math.cos(angle) * (core.w / 2 + out) - 3
    const y = core.y + core.h / 2 + Math.sin(angle) * (core.h / 2 + out * 0.6) - 3
    const box = { x, y, w: 6, h: 6, kind: Math.floor(roll() * 2), star }
    if (!overlaps(box, taken, 6)) return box
  }
  return null
}

function clusterOf(group: Group, size: number): Cluster {
  const boxes = pack(group, size)
  const core = boxes.length ? boundsOf(boxes) : { x: 0, y: -20, w: 0, h: 14 }
  const mid = core.x + core.w / 2
  const name = { group: group.id, text: group.name, x: mid - group.name.length * 3.6 - 6, y: core.y + core.h + 2, w: group.name.length * 7.2 + 12, h: 20 }
  const extras: ExtraBox[] = boxes.length ? [] : [{ x: mid - 3, y: core.y - 3, w: 6, h: 6, kind: 1, star: null }]
  const wanted = group.lessons.flatMap(lesson => lesson.extras)
  const drawnOnDesktop = group.id ? wanted : []
  const left = new Set(wanted)
  const taken = () => [...boxes, ...extras, name]
  for (const star of drawnOnDesktop) {
    const box = scatter(star, core, taken(), () => 16, 40)
    if (!box) continue
    extras.push(box)
    left.delete(star)
  }
  const bounds = boundsOf(taken())
  for (const star of left) {
    const box = scatter(star, core, taken(), attempt => 16 + attempt / 4, 400)
    if (box) extras.push(box)
  }
  return { id: group.id || "free study", boxes, extras, name, bounds }
}

function place(clusters: Cluster[], size: number, seed: number, width: number, height: number) {
  const stretch = Math.max(1, Math.min(2.6, width / height))
  const placed: Box[] = []
  for (const { id, bounds } of clusters) {
    const turn = random(hash(id) + seed * 7919)() * 2 * Math.PI
    let spot: Box | null = null
    for (let t = 0; t < 6000 && !spot; t++) {
      const angle = turn + t * 0.12
      const box = { x: Math.cos(angle) * t * 0.4 * stretch - bounds.w / 2, y: Math.sin(angle) * t * 0.4 - bounds.h / 2, w: bounds.w, h: bounds.h }
      if (!overlaps(box, placed, size * 0.35)) spot = box
    }
    if (!spot) return null
    placed.push(spot)
    const all = boundsOf(placed)
    if (all.w > width || all.h > height) return null
  }
  const all = boundsOf(placed)
  const left = (width - all.w) / 2 - all.x
  const top = (height - all.h) / 2 - all.y
  return clusters.map((cluster, i) => ({ cluster, dx: placed[i].x + left - cluster.bounds.x, dy: placed[i].y + top - cluster.bounds.y }))
}

function layout(groups: Group[], size: number, width: number, height: number): Arranged | null {
  const clusters = groups.map(group => clusterOf(group, size)).sort((a, b) => b.bounds.w * b.bounds.h - a.bounds.w * a.bounds.h)
  for (let seed = 0; seed < 8; seed++) {
    const placed = place(clusters, size, seed, width, height)
    if (!placed) continue
    const moved = <Item extends Box>(item: Item, dx: number, dy: number) => ({ ...item, x: item.x + dx, y: item.y + dy })
    return {
      width,
      height,
      lessons: placed.flatMap(({ cluster, dx, dy }) => cluster.boxes.map(box => moved(box, dx, dy))),
      extras: placed.flatMap(({ cluster, dx, dy }) => cluster.extras.map(box => moved(box, dx, dy))),
      names: placed.map(({ cluster, dx, dy }) => moved(cluster.name, dx, dy)),
    }
  }
  return null
}

export function arrange(groups: Group[], width = laptop.width, height = laptop.height): Arranged {
  const count = groups.reduce((total, group) => total + Math.max(1, group.lessons.length), 0)
  let size = Math.max(72, Math.min(190, Math.sqrt((width * height * 0.2) / Math.max(1, count) / 0.42)))
  for (let i = 0; i < 12; i++, size *= 0.92) {
    const plan = layout(groups, size, width, height)
    if (plan) return plan
  }
  return arrange(groups, width * 1.4, height * 1.4)
}
