const GREEK = [
    "alpha", "beta", "gamma", "delta", "epsilon", "varepsilon", "zeta", "eta", "theta", "vartheta", "iota", "kappa",
    "lambda", "mu", "nu", "xi", "pi", "rho", "sigma", "tau", "upsilon", "phi", "varphi", "chi", "psi", "omega",
    "Gamma", "Delta", "Theta", "Lambda", "Xi", "Pi", "Sigma", "Upsilon", "Phi", "Psi", "Omega",
]
const FUNCTIONS = [
    "sin", "cos", "tan", "sec", "csc", "cot", "arcsin", "arccos", "arctan", "sinh", "cosh", "tanh", "coth",
    "log", "ln", "lg", "exp", "det", "lim", "max", "min", "gcd",
]
const ROOTS = ["sqrt", "cbrt", "root", "abs"]
const NAMES = new Set([...GREEK, ...FUNCTIONS, ...ROOTS, "infinity"])
const PREFIXES = [...NAMES].sort((a, b) => b.length - a.length)
const UNITS = new Set([
    "m", "s", "g", "kg", "km", "cm", "mm", "nm", "um", "N", "kN", "J", "kJ", "W", "kW", "Pa", "kPa", "Hz", "V", "A",
    "mA", "K", "C", "mol", "L", "mL", "h", "min", "rad", "deg", "eV", "AU", "ly",
])

const CONNECTIVES = new Set([
    "and", "or", "so", "if", "then", "since", "because", "therefore", "hence", "thus", "where", "when", "but",
    "و", "أو", "او", "إذن", "اذن", "إذا", "اذا", "ثم", "حيث", "لأن", "لكن",
])

const OPERATORS = [
    ["<=>", "\\Leftrightarrow"], [">=", "\\geq"], ["<=", "\\leq"], ["!=", "\\neq"], ["~=", "\\approx"],
    ["+-", "\\pm"], ["-+", "\\mp"], ["->", "\\rightarrow"], ["=>", "\\Rightarrow"],
]
const SYMBOLS = {
    "×": ["op", "\\times"], "÷": ["op", "\\div"], "·": ["op", "\\cdot"], "⋅": ["op", "\\cdot"],
    "≥": ["op", "\\geq"], "≤": ["op", "\\leq"], "≠": ["op", "\\neq"], "≈": ["op", "\\approx"],
    "±": ["op", "\\pm"], "∓": ["op", "\\mp"], "→": ["op", "\\rightarrow"], "⇒": ["op", "\\Rightarrow"],
    "⇔": ["op", "\\Leftrightarrow"], "←": ["op", "\\leftarrow"], "∴": ["op", "\\therefore"], "~": ["op", "\\sim"],
    "+": ["op", "+"], "-": ["op", "-"], "=": ["op", "="], "<": ["op", "<"], ">": ["op", ">"], ",": ["comma", ","],
    ";": ["op", ";"], ":": ["op", ":"], "!": ["op", "!"], "'": ["op", "'"], "|": ["op", "|"], "?": ["op", "?"],
    "%": ["op", "\\%"], "&": ["op", "\\&"], "#": ["op", "\\#"], "$": ["op", "\\$"], ".": ["op", "."],
    "∞": ["symbol", "\\infty"], "∠": ["symbol", "\\angle"], "∆": ["symbol", "\\Delta"], "µ": ["symbol", "\\mu"],
    "√": ["name", "sqrt"], "∛": ["name", "cbrt"], "π": ["name", "pi"],
    "(": ["open", "("], "[": ["open", "["], "{": ["open", "\\{"],
    ")": ["close", ")"], "]": ["close", "]"], "}": ["close", "\\}"],
    "^": ["sup"], "_": ["sub"], "/": ["slash"], "*": ["star"], "°": ["degree"],
}
const GREEK_LETTERS = {
    "α": "alpha", "β": "beta", "γ": "gamma", "δ": "delta", "ε": "epsilon", "ζ": "zeta", "η": "eta", "θ": "theta",
    "ι": "iota", "κ": "kappa", "λ": "lambda", "μ": "mu", "ν": "nu", "ξ": "xi", "π": "pi", "ρ": "rho", "σ": "sigma",
    "ς": "sigma", "τ": "tau", "υ": "upsilon", "φ": "phi", "χ": "chi", "ψ": "psi", "ω": "omega", "Γ": "Gamma",
    "Δ": "Delta", "Θ": "Theta", "Λ": "Lambda", "Ξ": "Xi", "Π": "Pi", "Σ": "Sigma", "Υ": "Upsilon", "Φ": "Phi",
    "Ψ": "Psi", "Ω": "Omega",
}
const BOOK_FUNCTIONS = { "لوهـ": "ln", "لوه": "ln", "جتا": "cos", "ظتا": "cot", "قتا": "csc", "نها": "lim", "جا": "sin", "ظا": "tan", "قا": "sec", "حتا": "cos", "حا": "sin", "لو": "log" }
const BOOK_LETTERS = {
    "س": "x", "ص": "y", "ع": "z", "ن": "n", "د": "f", "ر": "g", "ك": "k", "أ": "a", "ا": "a", "ب": "b", "جـ": "c", "ج": "c",
    "ء": "d", "هـ": "e", "ه": "e", "ل": "l", "م": "m", "نق": "r", "ط": "pi", "ت": "i", "ف": "s", "ح": "V", "ق": "F", "حـ": "c",
    "ٮ": "b", "ں": "n",
}
const SUPERSCRIPTS = { "⁰": "0", "¹": "1", "²": "2", "³": "3", "⁴": "4", "⁵": "5", "⁶": "6", "⁷": "7", "⁸": "8", "⁹": "9", "⁺": "+", "⁻": "-", "ⁿ": "n" }
const SUBSCRIPTS = { "₀": "0", "₁": "1", "₂": "2", "₃": "3", "₄": "4", "₅": "5", "₆": "6", "₇": "7", "₈": "8", "₉": "9" }
const DELIMITERS = { "(": "(", "[": "[", "\\{": "\\{", ")": ")", "]": "]", "\\}": "\\}" }

function western(text) {
    return text
        .replace(/[‎‏؜‪-‮⁦-⁩]/g, "")
        .replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 0x660))
        .replace(/[۰-۹]/g, d => String(d.charCodeAt(0) - 0x6f0))
        .replace(/٫/g, ".")
        .replace(/٬/g, "")
        .replace(/،/g, ",")
        .replace(/[−–]/g, "-")
}

const foreign = ch => ch > "\u007f" && !/\s/.test(ch) && !(ch in SYMBOLS) && !(ch in GREEK_LETTERS) && !(ch in SUPERSCRIPTS) && !(ch in SUBSCRIPTS)
const last = nodes => nodes[nodes.length - 1]

function bookLatin(text) {
    let latin = ""
    let rest = text
    for (let name; (name = Object.keys(BOOK_FUNCTIONS).find(name => rest.startsWith(name)));) {
        latin += BOOK_FUNCTIONS[name]
        rest = rest.slice(name.length)
    }
    if (rest && !(rest in BOOK_LETTERS))
        return ""
    return latin + (BOOK_LETTERS[rest] ?? "")
}

function tokenize(text) {
    const tokens = []
    let i = 0
    const run = (accepts) => {
        const start = i
        while (i < text.length && accepts(text[i]))
            i++
        return text.slice(start, i)
    }
    const digits = () => run(c => c >= "0" && c <= "9")
    while (i < text.length) {
        const ch = text[i]
        const operator = OPERATORS.find(([typed]) => text.startsWith(typed, i))
        const decimal = () => text[i] === "." && /[0-9]/.test(text[i + 1] ?? "")
        if (/\s/.test(ch)) {
            run(c => /\s/.test(c))
            tokens.push({ kind: "space" })
        } else if (/[0-9]/.test(ch) || decimal()) {
            const whole = digits()
            tokens.push({ kind: "num", text: decimal() ? `${whole}.${(i++, digits())}` : whole })
        } else if (/[A-Za-z]/.test(ch)) {
            tokens.push({ kind: "word", text: run(c => /[A-Za-z]/.test(c)) })
        } else if (operator) {
            i += operator[0].length
            tokens.push({ kind: "op", tex: operator[1] })
        } else if (ch in SUPERSCRIPTS || ch in SUBSCRIPTS) {
            const table = ch in SUPERSCRIPTS ? SUPERSCRIPTS : SUBSCRIPTS
            tokens.push({ kind: table === SUPERSCRIPTS ? "sup" : "sub", text: [...run(c => c in table)].map(c => table[c]).join("") })
        } else if (ch in GREEK_LETTERS) {
            i++
            tokens.push({ kind: "name", name: GREEK_LETTERS[ch] })
        } else if (ch in SYMBOLS) {
            i++
            const [kind, tex] = SYMBOLS[ch]
            tokens.push(kind === "name" ? { kind, name: tex } : { kind, tex })
        } else if (foreign(ch)) {
            const text = run(foreign)
            const latin = bookLatin(text)
            tokens.push(latin ? { kind: "word", text: latin } : { kind: "text", text })
        } else {
            i++
        }
    }
    return tokens
}

function decompose(word) {
    if (NAMES.has(word))
        return [{ name: word }]
    for (const prefix of PREFIXES) {
        const rest = word.slice(prefix.length)
        if (word.startsWith(prefix) && (rest.length === 1 || NAMES.has(rest)))
            return [{ name: prefix }, ...decompose(rest)]
    }
    return [{ letters: word }]
}

function join(nodes) {
    let tex = ""
    for (const node of nodes) {
        if (/\\[A-Za-z]+$/.test(tex) && /^[A-Za-z0-9]/.test(node.tex))
            tex += " "
        tex += node.tex
    }
    return tex
}

const tall = tex => /\\frac|\\sqrt\[|\\sqrt\{[^}]*\\frac/.test(tex)

function wrap(open, inner, close) {
    if (!close)
        return open + inner
    return tall(inner) ? `\\left${open}${inner}\\right${close}` : open + inner + close
}

class Parser {
    constructor(tokens) {
        this.tokens = tokens
        this.at = 0
        this.inScript = false
    }

    peek(offset = 0) {
        return this.tokens[this.at + offset]
    }

    take() {
        return this.tokens[this.at++]
    }

    skipSpaces() {
        while (this.peek()?.kind === "space")
            this.at++
    }

    peekPastSpaces() {
        let k = 0
        while (this.peek(k)?.kind === "space")
            k++
        return this.peek(k)
    }

    sequence(stops = []) {
        const nodes = []
        for (let token = this.peek(); token && !stops.includes(token.kind); token = this.peek()) {
            this.at++
            this.add(nodes, token)
        }
        return nodes
    }

    add(nodes, token) {
        switch (token.kind) {
        case "num":
            nodes.push(this.postfix({ tex: token.text, atom: true, number: true }))
            this.unit(nodes)
            break
        case "word":
        case "text":
            if (this.afterWord(token))
                nodes.push({ tex: "\\ ", atom: false })
            if (CONNECTIVES.has(token.text))
                nodes.push({ tex: `${nodes.length && !last(nodes).tex.endsWith("\\ ") ? "\\ " : ""}\\text{${token.text}}\\ `, atom: false })
            else if (token.kind === "word")
                this.word(nodes, token.text)
            else
                nodes.push({ tex: `\\text{${token.text}}`, atom: true })
            break
        case "name":
            nodes.push(this.named(token.name))
            break
        case "symbol":
            nodes.push({ tex: token.tex, atom: true })
            break
        case "open":
            nodes.push(this.group(token.tex))
            break
        case "close":
        case "op":
        case "comma":
            nodes.push({ tex: token.tex, atom: false })
            break
        case "sup":
        case "sub":
            this.script(nodes, token)
            break
        case "degree":
            this.script(nodes, { kind: "sup", text: "\\circ" })
            break
        case "slash":
            this.fraction(nodes)
            break
        case "star":
            nodes.push({ tex: last(nodes)?.number && this.peekPastSpaces()?.kind === "num" ? "\\times" : "\\cdot", atom: false })
            break
        }
    }

    afterWord(token) {
        const [before, gap] = [this.tokens[this.at - 3], this.tokens[this.at - 2]]
        const wordy = t => !CONNECTIVES.has(t?.text) && (t?.kind === "text" || (t?.kind === "word" && decompose(t.text)[0].letters !== undefined))
        return gap?.kind === "space" && wordy(before) && wordy(token) && Math.max(before.text.length, token.text.length) >= 3
    }

    word(nodes, text) {
        const pieces = decompose(text)
        for (let index = 0; index < pieces.length; index++) {
            const { name, letters } = pieces[index]
            const final = index === pieces.length - 1
            if (letters) {
                nodes.push({ tex: letters, atom: true })
            } else if (ROOTS.includes(name) && !final) {
                const rest = pieces.slice(index + 1).map(piece => (piece.letters ? { tex: piece.letters } : this.named(piece.name, false)))
                nodes.push(this.root(name, [join(rest)]))
                return
            } else {
                nodes.push(this.named(name, final))
            }
        }
    }

    named(name, takesArguments = true) {
        if (GREEK.includes(name))
            return { tex: `\\${name}`, atom: true }
        if (name === "infinity")
            return { tex: "\\infty", atom: true }
        if (ROOTS.includes(name))
            return this.root(name, takesArguments ? this.argumentList() : [""])
        const node = { tex: `\\${name}`, atom: false }
        if (!takesArguments)
            return node
        while (this.peek()?.kind === "sup" || this.peek()?.kind === "sub")
            this.attach(node, this.take())
        if (this.peekPastSpaces()?.kind === "open" && this.peekPastSpaces().tex === "(") {
            this.skipSpaces()
            const group = this.group(this.take().tex)
            node.tex += group.tex
            node.atom = true
        }
        return node
    }

    argumentList() {
        if (this.peekPastSpaces()?.kind !== "open" || this.peekPastSpaces().tex !== "(") {
            const operand = this.operand("arg")
            return [operand ? this.postfix(operand).tex : ""]
        }
        this.skipSpaces()
        this.take()
        const list = [join(this.sequence(["close", "comma"]))]
        while (this.peek()?.kind === "comma") {
            this.take()
            list.push(join(this.sequence(["close", "comma"])))
        }
        if (this.peek()?.kind === "close")
            this.take()
        return list
    }

    root(name, args) {
        const [first, second] = args
        const tex = {
            sqrt: `\\sqrt{${args.join(",")}}`,
            cbrt: `\\sqrt[3]{${first}}`,
            root: second === undefined ? `\\sqrt{${first}}` : `\\sqrt[${first}]{${second}}`,
            abs: `\\left|${first}\\right|`,
        }[name]
        return { tex, atom: true }
    }

    group(open) {
        const inner = join(this.sequence(["close"]))
        const close = this.peek()?.kind === "close" ? this.take().tex : ""
        return { tex: wrap(open, inner, close), inner: open === "(" ? inner : undefined, atom: true }
    }

    operand(kind) {
        this.skipSpaces()
        let sign = ""
        if (kind !== "sub" && this.peek()?.kind === "op" && (this.peek().tex === "-" || this.peek().tex === "+"))
            sign = this.take().tex
        const token = this.peek()
        const node = text => ({ tex: sign + text, atom: true })
        switch (token?.kind) {
        case "num":
            this.at++
            return Object.assign(node(token.text), { number: !sign })
        case "open": {
            this.at++
            const outside = this.inScript
            this.inScript = outside || kind === "sup" || kind === "sub"
            const group = this.group(token.tex)
            this.inScript = outside
            return node(group.inner ?? group.tex)
        }
        case "word":
            return this.operandWord(kind, token, node)
        case "name":
            this.at++
            return node(this.named(token.name).tex)
        case "symbol":
            this.at++
            return node(token.tex)
        case "text":
            this.at++
            return node(`\\text{${token.text}}`)
        default:
            return sign ? node("") : null
        }
    }

    operandWord(kind, token, node) {
        if (kind === "sub") {
            this.at++
            return node(GREEK.includes(token.text) ? `\\${token.text}` : token.text)
        }
        const [first] = decompose(token.text)
        const taken = first.name ?? first.letters[0]
        token.text = token.text.slice(taken.length)
        if (!token.text)
            this.at++
        return node(first.name ? this.named(first.name, !token.text).tex : taken)
    }

    postfix(node) {
        while (this.peek()?.kind === "sup" || this.peek()?.kind === "sub" || this.peek()?.kind === "degree") {
            const token = this.take()
            this.attach(node, token.kind === "degree" ? { kind: "sup", text: "\\circ" } : token)
        }
        return node
    }

    attach(node, token) {
        const content = token.text ?? this.operand(token.kind)?.tex
        if (content === undefined)
            return
        if (node[token.kind]) {
            node.tex = `{${node.tex}}`
            node.sup = node.sub = false
        }
        node.tex += `${token.kind === "sup" ? "^" : "_"}{${content}}`
        node[token.kind] = true
        node.inner = undefined
    }

    script(nodes, token) {
        const base = last(nodes)?.atom ? last(nodes) : { tex: "{}", atom: true }
        if (base !== last(nodes))
            nodes.push(base)
        this.attach(base, token)
    }

    fraction(nodes) {
        const numerator = last(nodes)
        const denominator = numerator?.atom && !this.inScript ? this.operand("slash") : null
        if (!denominator) {
            nodes.push({ tex: "{/}", atom: false })
            return
        }
        this.postfix(denominator)
        nodes.pop()
        nodes.push({ tex: `\\frac{${numerator.inner ?? numerator.tex}}{${denominator.tex}}`, atom: true })
    }

    unit(nodes) {
        if (this.peek()?.kind !== "space")
            return
        const start = this.at
        this.skipSpaces()
        const parts = []
        let words = 0
        for (;;) {
            const token = this.peek()
            if (!token || !(token.kind === "word" || token.kind === "text") || !isUnit(token))
                break
            this.at++
            words += token.text.length > 1 ? 1 : 0
            let part = token.kind === "text" ? `\\text{${token.text}}` : token.text
            if (this.peek()?.kind === "sup") {
                const power = this.take().text ?? this.operand("sup")?.tex
                if (power)
                    part += `^{${power}}`
            }
            parts.push(part)
            const next = this.peek()
            if (next?.kind === "slash" || next?.kind === "star" || (next?.kind === "op" && next.tex === "\\cdot")) {
                this.at++
                parts.push(next.kind === "slash" ? "{/}" : "\\cdot ")
            } else if (next?.kind === "space" && isUnit(this.peekPastSpaces())) {
                this.skipSpaces()
                parts.push("\\,")
            } else {
                break
            }
        }
        if (["{/}", "\\cdot ", "\\,"].includes(parts[parts.length - 1])) {
            this.at--
            parts.pop()
        }
        const after = this.peekPastSpaces()
        const ends = !after || ["op", "comma", "close"].includes(after.kind)
        if (!parts.length || (!words && parts.length === 1 && !ends)) {
            this.at = start
            return
        }
        nodes.push({ tex: `\\,\\mathrm{${parts.join("")}}`, atom: false })
    }
}

function isUnit(token) {
    if (CONNECTIVES.has(token?.text))
        return false
    if (token?.kind === "text")
        return true
    if (token?.kind !== "word")
        return false
    return UNITS.has(token.text) || (token.text.length >= 3 && !NAMES.has(token.text) && !decompose(token.text)[0].name)
}

export function toLatex(text) {
    if (typeof text !== "string" || !text.trim())
        return ""
    if (text.includes("\\"))
        return text.trim()
    return join(new Parser(tokenize(western(text))).sequence())
}
