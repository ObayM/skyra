const signs: Record<string, string> = {
  alpha: "α", beta: "β", gamma: "γ", delta: "δ", epsilon: "ε", varepsilon: "ε", zeta: "ζ", eta: "η", theta: "θ", vartheta: "θ", iota: "ι", kappa: "κ", lambda: "λ", mu: "μ", nu: "ν", xi: "ξ", pi: "π", rho: "ρ", sigma: "σ", tau: "τ", phi: "φ", varphi: "φ", chi: "χ", psi: "ψ", omega: "ω",
  Gamma: "Γ", Delta: "Δ", Theta: "Θ", Lambda: "Λ", Xi: "Ξ", Pi: "Π", Sigma: "Σ", Phi: "Φ", Psi: "Ψ", Omega: "Ω",
  times: " × ", cdot: " · ", div: " ÷ ", pm: " ± ", mp: " ∓ ", ast: " * ",
  le: " ≤ ", leq: " ≤ ", ge: " ≥ ", geq: " ≥ ", ne: " ≠ ", neq: " ≠ ", approx: " ≈ ", equiv: " ≡ ", cong: " ≅ ", sim: " ~ ", propto: " ∝ ", parallel: " ∥ ", perp: " ⊥ ",
  in: " ∈ ", notin: " ∉ ", subset: " ⊂ ", subseteq: " ⊆ ", cup: " ∪ ", cap: " ∩ ", setminus: " − ", mid: " | ",
  to: " → ", rightarrow: " → ", longrightarrow: " → ", xrightarrow: " → ", leftarrow: " ← ", leftrightarrow: " ↔ ", rightleftharpoons: " ⇌ ", Rightarrow: " ⇒ ", implies: " ⇒ ", Leftrightarrow: " ⇔ ", iff: " ⇔ ", uparrow: "↑", downarrow: "↓",
  infty: "∞", partial: "∂", nabla: "∇", int: "∫", oint: "∮", sum: "∑", prod: "∏", angle: "∠", triangle: "△", circ: "°", degree: "°", emptyset: "∅", varnothing: "∅", therefore: "∴", because: "∵", forall: "∀", exists: "∃", hbar: "ħ", ell: "ℓ", prime: "′",
  dots: "…", ldots: "…", cdots: "…", quad: " ", qquad: " ", left: "", right: "", big: "", Big: "", bigg: "", Bigg: "", displaystyle: "", limits: "",
}
const names = new Set(["sin", "cos", "tan", "cot", "sec", "csc", "arcsin", "arccos", "arctan", "sinh", "cosh", "tanh", "log", "ln", "exp", "lim", "max", "min", "det", "gcd"])

const lettersOf = (from: string, to: string) => new Map([...from].map((letter, at) => [letter, [...to][at]]))
const raised = lettersOf("0123456789+-−=()nix′", "⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁻⁼⁽⁾ⁿⁱˣ′")
const lowered = lettersOf("0123456789+-−=()aehijklmnoprstuvx", "₀₁₂₃₄₅₆₇₈₉₊₋₋₌₍₎ₐₑₕᵢⱼₖₗₘₙₒₚᵣₛₜᵤᵥₓ")

const math = /(\$\$[^$]+\$\$|\$[^$\n]+\$)/
const arabic = /[\u0600-\u06ff]/

function whole(text: string) {
  const inside = text.trim()
  return /[\s+\-−=×·/]/.test(inside) ? `(${inside})` : inside
}

function set(letters: Map<string, string>, mark: string, text: string) {
  const inside = [...text.trim()]
  return inside.every(letter => letters.has(letter)) ? inside.map(letter => letters.get(letter)).join("") : `${mark}${whole(text)}`
}

const steps: [RegExp, (...found: string[]) => string][] = [
  [/\\[dtc]?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, (_, over, under) => `${whole(over)}/${whole(under)}`],
  [/\\sqrt\s*(?:\[([^\]]*)\])?\s*\{([^{}]*)\}/g, (_, degree, under) => `${degree ? set(raised, "", degree) : ""}√${whole(under)}`],
  [/\^\s*\{([^{}]*)\}/g, (_, text) => set(raised, "^", text)],
  [/_\s*\{([^{}]*)\}/g, (_, text) => set(lowered, "_", text)],
  [/\\(?![dtc]?frac|sqrt)[A-Za-z]+\*?\s*\{([^{}]*)\}/g, (_, text) => text],
]

function unwrapped(tex: string): string {
  const next = steps.reduce((text, [found, put]) => text.replace(found, put), tex)
  if (next !== tex) return unwrapped(next)
  const bare = tex.replace(/\{([^{}]*)\}/, "$1")
  return bare === tex ? tex : unwrapped(bare)
}

function readableMath(tex: string) {
  const prepared = tex
    .replace(/\\(?:begin|end)\s*\{[^}]*\}|\\\\|\\[,;:! ]|[&~]/g, " ")
    .replace(/\\([{}])/g, (_, brace) => (brace === "{" ? "\ue000" : "\ue001"))
    .replace(/\\([%$#&_])/g, "$1")
    .replace(/\^\s*(?:\{\s*\\circ\s*\}|\\circ)/g, "°")
    .replace(/\\([A-Za-z]+)/g, (command, name) => signs[name] ?? (names.has(name) ? ` ${name} ` : command))
    .replace(/\\(?:vec|bar|hat|dot|mathbf|mathrm)\s*([A-Za-z0-9])/g, "$1")
    .replace(/(\\[dtc]?frac)\s*([^\s{\\])\s*([^\s{\\])/g, "$1{$2}{$3}")
    .replace(/(\\sqrt)\s*([^\s{[\\])/g, "$1{$2}")
    .replace(/([\^_])\s*([^\s{\\])/g, "$1{$2}")
  return unwrapped(prepared).replace(/[\\{}]/g, "").replace(/\ue000/g, "{").replace(/\ue001/g, "}").replace(/\s+/g, " ").replace(/ _\(/g, " (").trim()
}

function readableWords(markdown: string) {
  return markdown
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/^[\s:|-]*-{3,}[\s:|-]*$/gm, "")
    .replace(/^\s*(?:#{1,6}|>|[-*+])\s+/gm, "")
    .replace(/\*\*|__|~~|`+|\|/g, " ")
    .replace(/\*(?=\S)|(?<=\S)\*/g, "")
}

const isolated = (text: string) => `${arabic.test(text) ? "\u2067" : "\u2066"}${text}\u2069`

export function readable(markdown: string) {
  const parts = markdown.split(math).map((part, at) => (at % 2 ? isolated(readableMath(part.replace(/^\$+|\$+$/g, ""))) : readableWords(part)))
  return parts.join("").replace(/\s+/g, " ").replace(/ (?=[.,،؛:؟?!)])/g, "").trim()
}
