import type { Box } from "./layout"

export type Size = { width: number; height: number }
export type Camera = { x: number; y: number; scale: number }
export type Range = { least: number; most: number }

export const margin = 28
const closest = 2.2
const widest = 1.25

export function rangeOf(start: number, size: number, scale: number, room: number, covered = 0): Range {
  "worklet"
  const least = room - margin - (start + size) * scale
  const most = margin - start * scale
  const middle = (least + most) / 2
  return least < most ? { least: least - covered, most } : { least: middle - covered, most: middle }
}

export function within(value: number, { least, most }: Range) {
  "worklet"
  return Math.min(most, Math.max(least, value))
}

export function stretched(value: number, range: Range, room: number) {
  "worklet"
  const edge = within(value, range)
  const past = value - edge
  return edge + Math.sign(past) * room * (1 - 1 / ((Math.abs(past) * 0.55) / room + 1))
}

export function zoomed(at: number, focal: number, from: number, to: number) {
  "worklet"
  return focal - ((focal - at) * to) / from
}

export function pinched(scale: number, change: number, { least, most }: Range) {
  "worklet"
  const next = scale * change
  const past = (next < least && change < 1) || (next > most && change > 1)
  return past ? scale * change ** 0.35 : next
}

export function wholeSky(area: Box, view: Size): Camera {
  "worklet"
  const scale = Math.max(0.05, Math.min(widest, (view.width - 2 * margin) / area.w, (view.height - 2 * margin) / area.h))
  return { scale, x: view.width / 2 - (area.x + area.w / 2) * scale, y: view.height / 2 - (area.y + area.h / 2) * scale }
}

export function zoomRange(area: Box, view: Size): Range {
  "worklet"
  const least = wholeSky(area, view).scale
  return { least, most: Math.max(closest, least * 2) }
}

export function shifted(at: number, spot: number, room: number, edge: number) {
  "worklet"
  const seen = at + spot
  return seen < edge || seen > room - edge ? room / 2 - spot : at
}
