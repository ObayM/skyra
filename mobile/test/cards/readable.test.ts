import { expect, test } from "bun:test"
import { readable } from "../../src/cards/readable"

const plain = (text: string) => readable(text).replace(/[\u2066-\u2069]/g, "")

test("a formula reads as plain text", () => {
  const cases = [
    ["$x^2 + y_1$", "x² + y₁"],
    ["$\\frac{1}{2}$", "1/2"],
    ["$\\frac12$", "1/2"],
    ["$\\dfrac{a+b}{\\sqrt{c}}$", "(a+b)/√c"],
    ["$\\frac{x^{2}}{\\frac{b}{c}}$", "x²/(b/c)"],
    ["$x^{10} \\times \\sqrt[3]{8}$", "x¹⁰ × ³√8"],
    ["$e^{x+a}$", "e^(x+a)"],
    ["$\\sin\\theta \\leq 90^\\circ$", "sin θ ≤ 90°"],
    ["$\\mathrm{2H_2 + O_2 \\rightarrow 2H_2O}$", "2H₂ + O₂ → 2H₂O"],
    ["$\\vec{F} = m\\vec{a}$", "F = ma"],
    ["$\\vec a \\cdot \\vec b$", "a · b"],
    ["$\\left\\{1, 2\\right\\}$", "{1, 2}"],
    ["$\\lim_{x \\to 0} f(x)$", "lim (x → 0) f(x)"],
    ["$50\\%$", "50%"],
    ["$$\\int x\\,dx$$", "∫ x dx"],
  ]
  for (const [tex, text] of cases) expect(plain(tex)).toBe(text)
})

test("marks are dropped and lines are joined", () => {
  expect(plain("## Why does **ice** float?\n\n- it is *light*\n- `rho` is 2 * 3")).toBe("Why does ice float? it is light rho is 2 * 3")
  expect(plain("| a | b |\n|---|---|\n| 1 | 2 |")).toBe("a b 1 2")
  expect(plain("[Newton](http://x.y) said $F$.")).toBe("Newton said F.")
})

test("a formula keeps its own direction inside Arabic", () => {
  expect(readable("أوجد $x+1$ الآن")).toBe("أوجد \u2066x+1\u2069 الآن")
  expect(readable("$\\text{السرعة}$")).toBe("\u2067السرعة\u2069")
})

test("unfinished formulas do not hang or throw", () => {
  for (const tex of ["$\\frac{1}{$", "$x^$", "${{{$", "$\\$", "$", "$$", "$\\sqrt{$"]) expect(typeof readable(tex)).toBe("string")
})
