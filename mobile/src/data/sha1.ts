const turn = (word: number, by: number) => (word << by) | (word >>> (32 - by))

const rounds = [
  { add: 0x5a827999, mix: (b: number, c: number, d: number) => (b & c) | (~b & d) },
  { add: 0x6ed9eba1, mix: (b: number, c: number, d: number) => b ^ c ^ d },
  { add: 0x8f1bbcdc, mix: (b: number, c: number, d: number) => (b & c) | (b & d) | (c & d) },
  { add: 0xca62c1d6, mix: (b: number, c: number, d: number) => b ^ c ^ d },
]

function padded(bytes: Uint8Array) {
  const view = new DataView(new ArrayBuffer(Math.ceil((bytes.length + 9) / 64) * 64))
  bytes.forEach((byte, at) => view.setUint8(at, byte))
  view.setUint8(bytes.length, 0x80)
  view.setUint32(view.byteLength - 4, bytes.length * 8)
  return view
}

export function sha1(text: string) {
  const view = padded(new TextEncoder().encode(text))
  const state = [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476, 0xc3d2e1f0]
  for (let start = 0; start < view.byteLength; start += 64) {
    const words = Array.from({ length: 16 }, (_, at) => view.getInt32(start + at * 4))
    for (let at = 16; at < 80; at++) words.push(turn(words[at - 3] ^ words[at - 8] ^ words[at - 14] ^ words[at - 16], 1))
    let [a, b, c, d, e] = state
    words.forEach((word, at) => {
      const { add, mix } = rounds[Math.floor(at / 20)]
      const next = (turn(a, 5) + mix(b, c, d) + e + word + add) | 0
      ;[a, b, c, d, e] = [next, a, turn(b, 30), c, d]
    })
    ;[a, b, c, d, e].forEach((value, at) => (state[at] = (state[at] + value) | 0))
  }
  return state.map(value => (value >>> 0).toString(16).padStart(8, "0")).join("")
}
