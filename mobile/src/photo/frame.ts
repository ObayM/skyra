export type Size = { width: number; height: number }
export type Frame = Size & { x: number; y: number }
export type Grab = { left: boolean; top: boolean; right: boolean; bottom: boolean }

const near = 32
const least = 64
const longest = 1600

const between = (value: number, low: number, high: number) => {
  "worklet"
  return Math.max(low, Math.min(high, value))
}

export function fitted({ width, height }: Size, room: Size): Frame {
  const scale = Math.min(room.width / width, room.height / height)
  const shown = { width: width * scale, height: height * scale }
  return { x: (room.width - shown.width) / 2, y: (room.height - shown.height) / 2, ...shown }
}

export function grabbed(frame: Frame, x: number, y: number): Grab {
  "worklet"
  const fromLeft = Math.abs(x - frame.x)
  const fromRight = Math.abs(x - frame.x - frame.width)
  const fromTop = Math.abs(y - frame.y)
  const fromBottom = Math.abs(y - frame.y - frame.height)
  return { left: fromLeft < near && fromLeft <= fromRight, right: fromRight < near && fromRight < fromLeft, top: fromTop < near && fromTop <= fromBottom, bottom: fromBottom < near && fromBottom < fromTop }
}

export function dragged(frame: Frame, { left, top, right, bottom }: Grab, byX: number, byY: number, shown: Frame): Frame {
  "worklet"
  const endX = shown.x + shown.width
  const endY = shown.y + shown.height
  if (!left && !top && !right && !bottom) return { ...frame, x: between(frame.x + byX, shown.x, endX - frame.width), y: between(frame.y + byY, shown.y, endY - frame.height) }
  const x0 = left ? between(frame.x + byX, shown.x, frame.x + frame.width - least) : frame.x
  const y0 = top ? between(frame.y + byY, shown.y, frame.y + frame.height - least) : frame.y
  const x1 = right ? between(frame.x + frame.width + byX, frame.x + least, endX) : frame.x + frame.width
  const y1 = bottom ? between(frame.y + frame.height + byY, frame.y + least, endY) : frame.y + frame.height
  return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 }
}

export function cutOf(frame: Frame, shown: Frame, image: Size) {
  const scale = image.width / shown.width
  const originX = between(Math.round((frame.x - shown.x) * scale), 0, image.width - 1)
  const originY = between(Math.round((frame.y - shown.y) * scale), 0, image.height - 1)
  return { originX, originY, width: between(Math.round(frame.width * scale), 1, image.width - originX), height: between(Math.round(frame.height * scale), 1, image.height - originY) }
}

export function shrunk({ width, height }: Size) {
  if (Math.max(width, height) <= longest) return { width, height }
  return width >= height ? { width: longest, height: null } : { width: null, height: longest }
}
