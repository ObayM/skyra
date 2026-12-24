import type { Size } from "./camera"

const field = { width: 1200, height: 700 }

export function dustIn({ width, height }: Size) {
  const zoom = Math.max(width / field.width, height / field.height)
  let seed = 3
  const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  return Array.from({ length: 220 }, () => {
    const x = width / 2 + (next() * field.width - field.width / 2) * zoom
    const y = height / 2 + (next() * field.height - field.height / 2) * zoom
    const radius = (0.35 + next() * 0.7) * zoom
    const light = 0.12 + next() * 0.5
    const fade = Math.max(0, 1 - Math.hypot((x - width * 0.5) / (width * 0.7), (y - height * 0.3) / (height * 0.7)))
    return { x, y, radius, opacity: light * fade }
  }).filter(({ x, y, opacity }) => opacity > 0 && x > 0 && y > 0 && x < width && y < height)
}
