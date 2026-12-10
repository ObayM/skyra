import { mkdirSync, writeFileSync } from "fs";
import { join } from "path";

type Pt = [number, number];
type Glyph = { width: number; strokes: Pt[][] };
type Token =
  | string
  | { sup: string; high?: boolean }
  | { sub: string }
  | { frac: [string, string]; parens?: boolean }
  | { sqrt: string }
  | { cross: string }
  | { strike: string }
  | { under: string };

const glyphs: Record<string, Glyph> = {
  "0": { width: 0.6, strokes: [[[0.3, 0], [0.08, 0.12], [0, 0.5], [0.08, 0.88], [0.3, 1], [0.52, 0.88], [0.6, 0.5], [0.52, 0.12], [0.3, 0]]] },
  "1": { width: 0.4, strokes: [[[0.08, 0.2], [0.28, 0], [0.28, 1]]] },
  "2": { width: 0.6, strokes: [[[0.03, 0.25], [0.15, 0.05], [0.33, 0], [0.52, 0.1], [0.55, 0.3], [0.4, 0.55], [0, 1], [0.6, 1]]] },
  "3": { width: 0.58, strokes: [[[0.03, 0.1], [0.28, 0], [0.5, 0.1], [0.52, 0.28], [0.25, 0.46], [0.52, 0.6], [0.56, 0.82], [0.33, 1], [0.02, 0.92]]] },
  "4": { width: 0.62, strokes: [[[0.42, 0], [0, 0.68], [0.6, 0.68]], [[0.44, 0.3], [0.44, 1]]] },
  "5": { width: 0.6, strokes: [[[0.55, 0], [0.12, 0], [0.06, 0.45], [0.3, 0.38], [0.52, 0.5], [0.56, 0.78], [0.35, 1], [0.03, 0.92]]] },
  "6": { width: 0.58, strokes: [[[0.5, 0.03], [0.22, 0.12], [0.04, 0.48], [0.06, 0.84], [0.28, 1], [0.5, 0.9], [0.55, 0.68], [0.34, 0.52], [0.06, 0.66]]] },
  "7": { width: 0.6, strokes: [[[0, 0], [0.6, 0], [0.22, 1]]] },
  "8": { width: 0.6, strokes: [[[0.3, 0.47], [0.07, 0.3], [0.1, 0.08], [0.3, 0], [0.5, 0.08], [0.53, 0.3], [0.3, 0.47], [0.03, 0.7], [0.08, 0.94], [0.3, 1], [0.52, 0.94], [0.57, 0.7], [0.3, 0.47]]] },
  "9": { width: 0.6, strokes: [[[0.55, 0.32], [0.34, 0.46], [0.08, 0.38], [0.05, 0.15], [0.3, 0], [0.53, 0.1], [0.56, 0.4], [0.5, 1]]] },
  a: { width: 0.55, strokes: [[[0.46, 0.52], [0.27, 0.42], [0.04, 0.6], [0.06, 0.9], [0.25, 1], [0.46, 0.82]], [[0.47, 0.42], [0.47, 1]]] },
  b: { width: 0.55, strokes: [[[0.06, 0], [0.06, 1]], [[0.06, 0.65], [0.26, 0.42], [0.46, 0.52], [0.5, 0.85], [0.27, 1], [0.06, 0.9]]] },
  c: { width: 0.52, strokes: [[[0.46, 0.5], [0.27, 0.42], [0.04, 0.6], [0.06, 0.9], [0.27, 1], [0.47, 0.93]]] },
  e: { width: 0.52, strokes: [[[0.05, 0.7], [0.46, 0.68], [0.4, 0.47], [0.22, 0.42], [0.03, 0.6], [0.07, 0.9], [0.26, 1], [0.46, 0.93]]] },
  i: { width: 0.22, strokes: [[[0.1, 0.42], [0.1, 1]], [[0.1, 0.2]]] },
  m: { width: 0.74, strokes: [[[0.05, 0.42], [0.05, 1]], [[0.05, 0.58], [0.2, 0.42], [0.34, 0.5], [0.36, 1]], [[0.36, 0.58], [0.52, 0.42], [0.66, 0.5], [0.68, 1]]] },
  r: { width: 0.45, strokes: [[[0.06, 0.42], [0.06, 1]], [[0.06, 0.62], [0.24, 0.44], [0.42, 0.44]]] },
  s: { width: 0.48, strokes: [[[0.42, 0.46], [0.22, 0.42], [0.05, 0.52], [0.18, 0.68], [0.4, 0.77], [0.36, 0.97], [0.14, 1], [0.02, 0.92]]] },
  t: { width: 0.45, strokes: [[[0.2, 0.08], [0.2, 0.9], [0.34, 1], [0.42, 0.95]], [[0.02, 0.42], [0.4, 0.42]]] },
  x: { width: 0.54, strokes: [[[0.02, 0.42], [0.5, 1]], [[0.5, 0.42], [0.02, 1]]] },
  y: { width: 0.54, strokes: [[[0.02, 0.42], [0.26, 0.86]], [[0.5, 0.42], [0.14, 1.38]]] },
  T: { width: 0.64, strokes: [[[0, 0.02], [0.62, 0]], [[0.31, 0], [0.31, 1]]] },
  "=": { width: 0.58, strokes: [[[0.02, 0.56], [0.55, 0.56]], [[0.02, 0.8], [0.55, 0.8]]] },
  "+": { width: 0.58, strokes: [[[0.29, 0.45], [0.29, 0.95]], [[0.04, 0.7], [0.54, 0.7]]] },
  "-": { width: 0.55, strokes: [[[0.05, 0.7], [0.5, 0.7]]] },
  "(": { width: 0.36, strokes: [[[0.3, -0.05], [0.08, 0.38], [0.08, 0.72], [0.3, 1.12]]] },
  ")": { width: 0.36, strokes: [[[0.06, -0.05], [0.28, 0.38], [0.28, 0.72], [0.06, 1.12]]] },
  ".": { width: 0.18, strokes: [[[0.08, 0.97]]] },
  " ": { width: 0.3, strokes: [] },
};

const H = 28;
const gap = 0.15;
const step = 2.4;

let seed = 7;
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const jitter = (amount: number) => (random() * 2 - 1) * amount;

type Ink = { points: number[] };
let strokes: Ink[] = [];
let lineOf: number[] = [];
let currentLine = 0;

function smooth(control: Pt[]): Pt[] {
  if (control.length < 3) return control;
  const out: Pt[] = [];
  for (let i = 0; i < control.length - 1; i++) {
    const p0 = control[Math.max(0, i - 1)], p1 = control[i], p2 = control[i + 1], p3 = control[Math.min(control.length - 1, i + 2)];
    for (let k = 0; k < 8; k++) {
      const t = k / 8, t2 = t * t, t3 = t2 * t;
      out.push([0, 1].map(d => 0.5 * (2 * p1[d] + (-p0[d] + p2[d]) * t + (2 * p0[d] - 5 * p1[d] + 4 * p2[d] - p3[d]) * t2 + (-p0[d] + 3 * p1[d] - 3 * p2[d] + p3[d]) * t3)) as Pt);
    }
  }
  out.push(control[control.length - 1]);
  return out;
}

function resample(path: Pt[]): Pt[] {
  if (path.length < 2) return path;
  const out: Pt[] = [path[0]];
  let carry = 0;
  for (let i = 1; i < path.length; i++) {
    const [ax, ay] = path[i - 1], [bx, by] = path[i];
    const length = Math.hypot(bx - ax, by - ay);
    let at = step - carry;
    while (at <= length) {
      out.push([ax + ((bx - ax) * at) / length, ay + ((by - ay) * at) / length]);
      at += step;
    }
    carry = length - (at - step);
  }
  const last = path[path.length - 1];
  if (Math.hypot(out[out.length - 1][0] - last[0], out[out.length - 1][1] - last[1]) > 0.5) out.push(last);
  return out;
}

function emit(path: Pt[]) {
  const points = path.length === 1 ? path : resample(smooth(path));
  const flat: number[] = [];
  points.forEach(([x, y], i) => {
    const t = points.length === 1 ? 0.5 : i / (points.length - 1);
    const pressure = Math.min(1, Math.max(0, 0.22 + 0.3 * Math.sqrt(Math.sin(Math.PI * t)) + jitter(0.03)));
    flat.push(+x.toFixed(2), +y.toFixed(2), +pressure.toFixed(3));
  });
  strokes.push({ points: flat });
  lineOf.push(currentLine);
}

type Pen = { x: number; base: number; slope: number; size: number };

function glyphStrokes(ch: string, pen: Pen, scale = 1, lift = 0) {
  const glyph = glyphs[ch];
  if (!glyph) throw new Error(`no glyph ${ch}`);
  const size = pen.size * scale * (1 + jitter(0.05));
  const dx = jitter(0.04 * H), dy = jitter(0.04 * H);
  const left = pen.x;
  for (const control of glyph.strokes) {
    emit(control.map(([gx, gy]) => {
      const x = left + gx * size + (1 - gy) * 0.1 * size + dx;
      const y = pen.base - lift + (gy - 1) * size + dy + (x - 20) * pen.slope;
      return [x, y] as Pt;
    }));
  }
  pen.x += (glyph.width + gap) * size;
}

function text(s: string, pen: Pen, scale = 1, lift = 0) {
  for (const ch of s) glyphStrokes(ch, pen, scale, lift);
}

function measure(s: string, scale = 1) {
  return [...s].reduce((w, ch) => w + (glyphs[ch].width + gap) * H * scale, 0);
}

function line(tokens: Token[], base: number, slope = jitter(0.012)) {
  const pen: Pen = { x: 24 + jitter(4), base, slope, size: H };
  const axis = () => pen.base - 0.32 * H + (pen.x - 20) * pen.slope;
  for (const token of tokens) {
    if (typeof token === "string") {
      text(token, pen);
    } else if ("sup" in token) {
      pen.x -= 0.05 * H;
      text(token.sup, pen, 0.58, (token.high ? 0.72 : 0.48) * H);
    } else if ("sub" in token) {
      text(token.sub, pen, 0.58, -0.22 * H);
    } else if ("frac" in token) {
      const [num, den] = token.frac;
      const width = Math.max(measure(num, 0.85), measure(den, 0.85)) + 0.25 * H;
      if (token.parens) {
        const top = axis() - 0.16 * H - 0.85 * H - 0.12 * H, bottom = axis() + 0.16 * H + 0.85 * H + 0.12 * H;
        emit([[pen.x + 0.3 * H, top], [pen.x + 0.06 * H, (top * 2 + bottom) / 3], [pen.x + 0.06 * H, (top + bottom * 2) / 3], [pen.x + 0.3 * H, bottom]]);
        pen.x += 0.45 * H;
      }
      const left = pen.x, bar = axis();
      emit([[left, bar + jitter(1)], [left + width, bar + jitter(1)]]);
      const numPen = { ...pen, x: left + (width - measure(num, 0.85)) / 2, base: bar - 0.16 * H - jitter(0.03 * H) };
      text(num, numPen, 0.85);
      const denPen = { ...pen, x: left + (width - measure(den, 0.85)) / 2, base: bar + 0.16 * H + 0.85 * H + jitter(0.03 * H) };
      text(den, denPen, 0.85);
      pen.x = left + width + gap * H;
      if (token.parens) {
        const top = axis() - 1.13 * H, bottom = axis() + 1.13 * H;
        emit([[pen.x + 0.06 * H, top], [pen.x + 0.3 * H, (top * 2 + bottom) / 3], [pen.x + 0.3 * H, (top + bottom * 2) / 3], [pen.x + 0.06 * H, bottom]]);
        pen.x += 0.5 * H;
      }
    } else if ("sqrt" in token) {
      const width = measure(token.sqrt);
      const x = pen.x, b = pen.base + (pen.x - 20) * pen.slope;
      emit([[x, b - 0.4 * H], [x + 0.12 * H, b - 0.45 * H], [x + 0.28 * H, b + 0.02 * H], [x + 0.5 * H, b - 1.1 * H], [x + 0.6 * H + width, b - 1.1 * H]]);
      pen.x += 0.55 * H;
      text(token.sqrt, pen);
    } else {
      const words = "cross" in token ? token.cross : "strike" in token ? token.strike : token.under;
      const from = pen.x;
      text(words, pen);
      const to = pen.x - gap * H;
      const at = (x: number) => pen.base + (x - 20) * pen.slope;
      if ("cross" in token) {
        const zig: Pt[] = [];
        for (let x = from - 3, k = 0; x <= to + 3; x += 0.2 * H, k++) zig.push([x, at(x) - (k % 2 ? 0.08 : 0.92) * H + jitter(2)]);
        emit(zig);
      } else if ("strike" in token) {
        emit([[from - 4, at(from) - 0.45 * H], [to + 4, at(to) - 0.5 * H]]);
      } else {
        emit([[from - 2, at(from) + 0.28 * H], [to + 6, at(to) + 0.25 * H]]);
      }
    }
    pen.x += jitter(1);
  }
}

function sheet(lines: Token[][], spacing: number, extras: (bases: number[]) => void = () => {}) {
  strokes = [];
  lineOf = [];
  const bases: number[] = [];
  let y = 30;
  lines.forEach((tokens, i) => {
    const before = strokes.length;
    const probe = 1000;
    currentLine = i;
    line(tokens, probe, 0);
    const ys = strokes.slice(before).flatMap(s => s.points.filter((_, k) => k % 3 === 1));
    const top = Math.min(...ys) - probe, bottom = Math.max(...ys) - probe;
    strokes.length = before;
    lineOf.length = before;
    const base = y - top;
    line(tokens, base);
    bases.push(base);
    y = base + bottom + spacing * H;
  });
  currentLine = -1;
  extras(bases);
  const expect: number[][] = lines.map(() => []);
  lineOf.forEach((l, s) => l >= 0 && expect[l].push(s));
  return { strokes, expect: lineOf.includes(-1) ? undefined : expect };
}

const out = process.argv[2];
if (!out) {
  console.error("usage: bun fixtures.ts <out-dir>");
  process.exit(2);
}
mkdirSync(out, { recursive: true });

const fixtures: Record<string, () => object> = {
  kepler: () => sheet([["T", { sup: "2" }, " = r", { sup: "3" }], ["T", { sup: "2" }, " = 4", { sup: "3" }, " = 12"], ["T = ", { sqrt: "12" }], ["T = 3.46 years"]], 0.75),
  fractions: () =>
    sheet(
      [
        ["x = ", { frac: ["a+1", "b-2"] }],
        ["2x", { sup: "2" }, " + 3x - 4 = 0"],
        ["x = ", { frac: ["-3+5", "4"], parens: true }],
        ["x = ", { frac: ["1", "2"] }],
      ],
      0.6,
    ),
  crossed: () => sheet([["3x + 6 = 12"], ["3x = ", { cross: "18" }, " 6"], [{ strike: "x = 3" }, "  ", { under: "x = 2" }]], 0.75),
  tight: () => sheet([["a", { sub: "1" }, " = 3.5"], ["x", { sup: "2", high: true }, " = 9"], ["y = 2x + 1"], ["s = 4.9t", { sup: "2" }], ["i = 6"]], 0.2),
  messy: () =>
    sheet([["3x + 6 = 12"], ["3x = 18"], ["x = 6"], ["x = 2"]], 0.75, bases => {
      emit([[40, bases[1] - 1.1 * H], [160, bases[2] + 0.2 * H]]);
      emit([[160, bases[1] - 1.1 * H], [40, bases[2] + 0.2 * H]]);
    }),
};

for (const [name, make] of Object.entries(fixtures)) {
  seed = 7;
  const path = join(out, `${name}.json`);
  writeFileSync(path, JSON.stringify(make()));
  console.log(`${path}\t${strokes.length} strokes`);
}
