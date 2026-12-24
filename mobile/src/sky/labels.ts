import type { Chart, Place } from "./chart"
import type { Box } from "./layout"

export type Label = { key: string; kind: "subject" | "lesson"; text: string; x: number; y: number; width: number; height: number; offset: number; from: number }

type Sized = Omit<Label, "from"> & { group: string; weight: number }

export const titlesFrom = 0.7
const gap = 6
const wideLetter = 0.62

const apart = (needed: number, distance: number) => (distance > 0 ? needed / distance : Infinity)

function clearOfLabel(label: Sized, other: Sized) {
  if (label.group === other.group && label.kind !== other.kind) return 0
  const across = apart((label.width + other.width) / 2 + gap, Math.abs(label.x - other.x))
  const down = apart(Math.max(label.height, other.height) + Math.abs(label.offset - other.offset), Math.abs(label.y - other.y))
  return Math.min(across, down)
}

function clearOfStars(label: Sized, area: Box) {
  if (area.y + area.h <= label.y) return 0
  const beside = apart(label.width / 2 + gap, Math.max(area.x - label.x, label.x - area.x - area.w))
  const below = apart(label.offset + label.height + gap, area.y - label.y)
  return Math.min(beside, below)
}

export function labelsOf(chart: Chart, fontScale: number): Label[] {
  const height = Math.round(21 * fontScale)
  const sized = (kind: Label["kind"], places: Place[], letter: number, widest: number, offset: number): Sized[] =>
    [...places].sort((a, b) => b.weight - a.weight).map(({ text, group, weight, x, y }, i) => ({
      key: `${kind}${i}`, kind, text, group, weight, x, y, height, offset, width: Math.min(widest, text.length * letter * wideLetter + 8) * fontScale,
    }))
  const placed: Label[] = []
  const earlier: Sized[] = []
  const add = (label: Sized, least: number) => {
    placed.push({ ...label, from: Math.max(least, ...earlier.map(other => clearOfLabel(label, other))) })
    earlier.push(label)
  }
  for (const label of sized("subject", chart.subjects, 14, 220, height + 8)) add(label, 0)
  for (const label of sized("lesson", chart.lessons, 13, 170, 6)) {
    add(label, Math.max(titlesFrom, ...chart.lessons.map(lesson => clearOfStars(label, lesson.area))))
  }
  return placed
}
