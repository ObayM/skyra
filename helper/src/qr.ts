const correction = [7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22]
const blockCount = [1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6]
const formats = [0x77c4, 0x72f3, 0x7daa, 0x789d, 0x662f, 0x6318, 0x6c41, 0x6976]
const masks: ((x: number, y: number) => boolean)[] = [
  (x, y) => (x + y) % 2 === 0,
  (_, y) => y % 2 === 0,
  x => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
  (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
  (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
]

const sizeOf = (version: number) => version * 4 + 17

function codewordsIn(version: number) {
  const marks = version > 1 ? Math.floor(version / 7) + 2 : 0
  const alignment = marks ? (25 * marks - 10) * marks - 55 : 0
  return Math.floor(((16 * version + 128) * version + 64 - alignment - (version >= 7 ? 36 : 0)) / 8)
}

const dataIn = (version: number) => codewordsIn(version) - correction[version - 1] * blockCount[version - 1]

function alignmentsOf(version: number) {
  if (version === 1) return []
  const count = Math.floor(version / 7) + 2
  const step = Math.ceil((version * 4 + 4) / (count * 2 - 2)) * 2
  return [6, ...Array.from({ length: count - 1 }, (_, at) => sizeOf(version) - 7 - (count - 2 - at) * step)]
}

function multiply(a: number, b: number) {
  let product = 0
  for (let bit = 7; bit >= 0; bit--) product = (product << 1) ^ ((product >>> 7) * 0x11d) ^ (((b >>> bit) & 1) * a)
  return product
}

function divisorOf(degree: number) {
  const divisor = [...Array(degree - 1).fill(0), 1]
  let root = 1
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < degree; j++) divisor[j] = multiply(divisor[j], root) ^ (divisor[j + 1] ?? 0)
    root = multiply(root, 2)
  }
  return divisor
}

function remainderOf(data: number[], divisor: number[]) {
  const rest = divisor.map(() => 0)
  for (const byte of data) {
    const factor = byte ^ rest.shift()!
    rest.push(0)
    divisor.forEach((value, at) => (rest[at] ^= multiply(value, factor)))
  }
  return rest
}

function packed(bytes: Uint8Array, version: number) {
  const room = dataIn(version)
  const lengthBits = version < 10 ? 8 : 16
  const bits = [bitsOf(4, 4), bitsOf(bytes.length, lengthBits), ...Array.from(bytes, byte => bitsOf(byte, 8))].flat()
  bits.push(...Array(Math.min(4, room * 8 - bits.length)).fill(0))
  while (bits.length % 8) bits.push(0)
  const data = Array.from({ length: bits.length / 8 }, (_, at) => parseInt(bits.slice(at * 8, at * 8 + 8).join(""), 2))
  for (let pad = 0xec; data.length < room; pad ^= 0xec ^ 0x11) data.push(pad)
  return data
}

const bitsOf = (value: number, length: number) => Array.from({ length }, (_, at) => (value >>> (length - 1 - at)) & 1)

function interleaved(data: number[], version: number) {
  const count = blockCount[version - 1]
  const divisor = divisorOf(correction[version - 1])
  const short = Math.floor(data.length / count)
  const longFrom = count - (data.length % count)
  let from = 0
  const blocks = Array.from({ length: count }, (_, at) => data.slice(from, (from += short + (at >= longFrom ? 1 : 0))))
  const checks = blocks.map(block => remainderOf(block, divisor))
  const woven = (parts: number[][]) => Array.from({ length: Math.max(...parts.map(part => part.length)) }, (_, at) => parts.flatMap(part => part[at] ?? [])).flat()
  return [...woven(blocks), ...woven(checks)]
}

function frameOf(version: number) {
  const size = sizeOf(version)
  const dark = Array.from({ length: size }, () => Array<boolean>(size).fill(false))
  const fixed = Array.from({ length: size }, () => Array<boolean>(size).fill(false))
  const put = (x: number, y: number, on: boolean) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return
    dark[y][x] = on
    fixed[y][x] = true
  }
  const square = (cx: number, cy: number, reach: number, on: (ring: number) => boolean) => {
    for (let dy = -reach; dy <= reach; dy++) for (let dx = -reach; dx <= reach; dx++) put(cx + dx, cy + dy, on(Math.max(Math.abs(dx), Math.abs(dy))))
  }
  for (let at = 0; at < size; at++) {
    put(6, at, at % 2 === 0)
    put(at, 6, at % 2 === 0)
  }
  for (const [x, y] of [[3, 3], [size - 4, 3], [3, size - 4]]) square(x, y, 4, ring => ring !== 2 && ring !== 4)
  const marks = alignmentsOf(version)
  const last = marks.length - 1
  marks.forEach((x, i) => marks.forEach((y, j) => {
    if (!((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0))) square(x, y, 2, ring => ring !== 1)
  }))
  if (version >= 7) {
    let rest = version
    for (let i = 0; i < 12; i++) rest = (rest << 1) ^ ((rest >>> 11) * 0x1f25)
    const bits = (version << 12) | rest
    for (let i = 0; i < 18; i++) {
      const on = ((bits >>> i) & 1) === 1
      const far = size - 11 + (i % 3)
      const near = Math.floor(i / 3)
      put(far, near, on)
      put(near, far, on)
    }
  }
  return { size, dark, fixed, put }
}

function putFormat(put: (x: number, y: number, on: boolean) => void, size: number, mask: number) {
  const on = (at: number) => ((formats[mask] >>> at) & 1) === 1
  for (let i = 0; i < 6; i++) put(8, i, on(i))
  put(8, 7, on(6))
  put(8, 8, on(7))
  put(7, 8, on(8))
  for (let i = 9; i < 15; i++) put(14 - i, 8, on(i))
  for (let i = 0; i < 8; i++) put(size - 1 - i, 8, on(i))
  for (let i = 8; i < 15; i++) put(8, size - 15 + i, on(i))
  put(8, size - 8, true)
}

function lay(bytes: number[], dark: boolean[][], fixed: boolean[][]) {
  const size = dark.length
  const bits = bytes.flatMap(byte => bitsOf(byte, 8))
  let at = 0
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5
    const upward = ((right + 1) & 2) === 0
    for (let step = 0; step < size; step++) {
      const y = upward ? size - 1 - step : step
      for (const x of [right, right - 1]) if (!fixed[y][x] && at < bits.length) dark[y][x] = bits[at++] === 1
    }
  }
}

function ugliness(dark: boolean[][]) {
  const lines = [...dark, ...dark.map((_, x) => dark.map(row => row[x]))].map(line => line.map(on => (on ? "1" : "0")).join(""))
  let score = 0
  for (const line of lines) {
    for (const run of line.match(/0{5,}|1{5,}/g) ?? []) score += run.length - 2
    score += 40 * (line.match(/(?=00001011101|10111010000)/g) ?? []).length
  }
  for (let y = 1; y < dark.length; y++)
    for (let x = 1; x < dark.length; x++) if (dark[y][x] === dark[y - 1][x] && dark[y][x] === dark[y][x - 1] && dark[y][x] === dark[y - 1][x - 1]) score += 3
  const share = dark.flat().filter(Boolean).length / dark.length ** 2
  return score + 10 * Math.floor(Math.abs(share - 0.5) * 20)
}

export function qrOf(text: string): boolean[][] {
  const bytes = new TextEncoder().encode(text)
  const version = correction.findIndex((_, at) => dataIn(at + 1) * 8 >= 4 + (at + 1 < 10 ? 8 : 16) + bytes.length * 8) + 1
  if (!version) throw new Error(`${bytes.length} bytes do not fit in a code`)
  const { size, dark, fixed, put } = frameOf(version)
  putFormat(put, size, 0)
  lay(interleaved(packed(bytes, version), version), dark, fixed)
  const tries = masks.map((mask, at) => {
    const masked = dark.map((row, y) => row.map((on, x) => on !== (!fixed[y][x] && mask(x, y))))
    putFormat((x, y, on) => (masked[y][x] = on), size, at)
    return masked
  })
  return tries.reduce((best, next) => (ugliness(next) < ugliness(best) ? next : best))
}

export const pathOf = (code: boolean[][]) => code.flatMap((row, y) => row.flatMap((on, x) => (on ? `M${x},${y}h1v1h-1z` : []))).join("")
