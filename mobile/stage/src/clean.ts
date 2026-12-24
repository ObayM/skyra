const LRI = "\u2066"
const RLI = "\u2067"
const PDI = "\u2069"
const FIRST_MATH = 0xe000

export type Cut = { text: string; math: Math[] }
export type Math = { tex: string; display: boolean }

export function clean(markdown: string): Cut {
  return cutMath(faceArabic(closeBold(markdown)))
}

export function wordLead(text: string) {
  const own = text.replace(/\u2066[^\u2069]*\u2069/g, " ")
  return (own.match(/\p{L}+/gu) ?? []).reduce((lead, word) => lead + (/^\p{Script=Arabic}/u.test(word) ? 1 : -1), 0)
}

export const isStanding = (text: string) => text.startsWith(LRI) && text.includes(RLI)

export const mathAt = (char: string, math: Math[]): Math | undefined => math[char.charCodeAt(0) - FIRST_MATH]

function closeBold(markdown: string) {
  const marks = markdown.replace(/`[^`]*`/g, "").match(/\*\*/g)?.length ?? 0
  if (marks % 2 === 0) return markdown
  const words = markdown.trimEnd()
  return words.endsWith("**") ? words.slice(0, -2) : `${words}**`
}

function cutMath(markdown: string): Cut {
  const math: Math[] = []
  const text = markdown.replace(/(```[\s\S]*?(?:```|$)|`[^`\n]*`)|\$\$([^$]+)\$\$|\$([^$\n]+)\$/g, (whole, code, display, inline) => {
    if (code) return whole
    math.push({ tex: (display ?? inline).trim(), display: display !== undefined })
    return String.fromCharCode(FIRST_MATH + math.length - 1)
  })
  return { text: isolatePhrases(text), math }
}

function isolatePhrases(text: string) {
  return text.replace(/(?:[\ue000-\uf8ff]|(?:±\s?|[+\-−])?\d+(?:[.,/:]\d+)*)(?: [A-Za-z]+)+/g, `${LRI}$&${PDI}`)
}

const ARROW = String.raw`\\(?:x?rightarrow|longrightarrow|to|Rightarrow|implies)(?![A-Za-z])(?:\[[^\]$]*\])?(?:\{[^{}$]*\})?`
const JOINED = new RegExp(String.raw`(${ARROW})\s*\$[ \t]*\$`, "g")
const ENDING = new RegExp(String.raw`\$([^$]*?)\s*(${ARROW})\s*\$(?=\s*[^\s.،؛:؟!])`, "g")
const LEADING = new RegExp(String.raw`(?<=\S)(\s*)\$\s*(${ARROW})([^$]+)\$`, "g")
const WORDS = String.raw`(?:\$[^$]+\$|\.(?=\d)|[^$.؟!؛])*`
const REACTION = new RegExp(String.raw`(\$[^$]*[^$\s][^$]*${ARROW}\s*\$)\s*(${WORDS}[^\s$.؟!؛،:]${WORDS})(?:\.|([؟!؛])|$)\s*`, "g")
const STRUCTURED = /^\s*(?:[-*+>|#]|\d+[.)])\s|\|/

function faceArabic(markdown: string) {
  return markdown.split("\n").map(faceLine).join("\n")
}

function faceLine(line: string) {
  if (line.includes("$$") || wordLead(line.replace(/\$[^$]*\$/g, "")) <= 0) return line
  const joined = line.replace(JOINED, "$1 ")
  return STRUCTURED.test(joined) ? turnArrows(joined) : standReactions(joined)
}

function standReactions(line: string) {
  let out = ""
  let from = 0
  for (const match of line.matchAll(REACTION)) {
    const [whole, formula, words, mark = ""] = match
    if ((words.match(/\*\*/g)?.length ?? 0) % 2) continue
    out += `${line.slice(from, match.index).trim()}\n\n${LRI}${formula} ${RLI}${turnArrows(words.trim())}${mark}${PDI}${PDI}\n\n`
    from = match.index + whole.length
  }
  return out + turnArrows(line.slice(from))
}

function turnArrows(line: string) {
  return line
    .replace(ENDING, (_, before, arrow) => `${before.trim() ? `$${before.trim()}$ ` : ""}$${turned(arrow)}$`)
    .replace(LEADING, (_, space, arrow, after) => `${space}$${turned(arrow)}$ $${after.trim()}$`)
    .replace(/(?<![A-Za-z])(\s*)→(?!\s*[A-Za-z])/g, "$1←")
}

function turned(arrow: string) {
  if (arrow.startsWith("\\to")) return "\\leftarrow"
  if (arrow.startsWith("\\implies")) return "\\Leftarrow"
  return arrow.replace("right", "left").replace("Right", "Left")
}
