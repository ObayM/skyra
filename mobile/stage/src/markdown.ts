import { wordLead } from "./clean"

export type Block =
  | { kind: "text"; text: string; rtl: boolean }
  | { kind: "heading"; text: string; rtl: boolean }
  | { kind: "code"; text: string }
  | { kind: "rule" }
  | { kind: "quote"; blocks: Block[]; rtl: boolean }
  | { kind: "list"; ordered: boolean; start: number; items: Block[][]; rtl: boolean }
  | { kind: "table"; head: string[]; align: string[]; rows: string[][]; rtl: boolean }

type Lines = { lines: string[]; at: number; rtl: boolean }

const HEADING = /^ {0,3}#{1,6}\s+(.*?)\s*#*$/
const RULE = /^ {0,3}(?:(?:-\s*){3,}|(?:\*\s*){3,}|(?:_\s*){3,})$/
const FENCE = /^\s*(```|~~~)/
const QUOTE = /^ {0,3}> ?/
const ITEM = /^(\s*)([-*+]|\d{1,9}[.)])\s+(.*)$/
const DELIMITERS = /^\s*\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)*\|?\s*$/

export function parse(text: string, rtl: boolean): Block[] {
  const total = wordLead(ownWords(text)) || wordLead(text)
  return blocksOf(text.split("\n"), total ? total > 0 : rtl)
}

function blocksOf(lines: string[], rtl: boolean): Block[] {
  const source = { lines, at: 0, rtl }
  const blocks: Block[] = []
  while (source.at < lines.length) {
    if (!lines[source.at].trim()) {
      source.at++
      continue
    }
    const block = next(source)
    if ("rtl" in block) source.rtl = block.rtl
    blocks.push(block)
  }
  return blocks
}

function next(source: Lines): Block {
  const line = source.lines[source.at]
  if (FENCE.test(line)) return code(source)
  if (RULE.test(line)) {
    source.at++
    return { kind: "rule" }
  }
  const heading = HEADING.exec(line)
  if (heading) {
    source.at++
    return { kind: "heading", text: heading[1], rtl: leansRight(heading[1], source.rtl) }
  }
  if (QUOTE.test(line)) return quote(source)
  if (opensTable(source.lines, source.at)) return table(source)
  if (ITEM.test(line)) return list(source)
  return text(source)
}

const ownWords = (text: string) => text.replace(/\*\*[^*]+\*\*|\*[^*]+\*|`[^`]*`/g, " ")

function leansRight(text: string, before: boolean) {
  const lead = wordLead(ownWords(text)) || wordLead(text)
  return lead ? lead > 0 : before
}

function opensTable(lines: string[], at: number) {
  return lines[at].includes("|") && at + 1 < lines.length && lines[at + 1].includes("-") && DELIMITERS.test(lines[at + 1])
}

const startsItem = (line: string) => /^\s*(?:[-*+]|1[.)])\s+\S/.test(line)
const interrupts = (lines: string[], at: number) =>
  [FENCE, RULE, HEADING, QUOTE].some(mark => mark.test(lines[at])) || startsItem(lines[at]) || opensTable(lines, at)

function take(source: Lines, goesOn: (at: number) => boolean) {
  const from = source.at++
  while (source.at < source.lines.length && goesOn(source.at)) source.at++
  return source.lines.slice(from, source.at)
}

function code(source: Lines): Block {
  const mark = FENCE.exec(source.lines[source.at])![1]
  const [, ...lines] = take(source, at => !source.lines[at].trim().startsWith(mark))
  source.at++
  return { kind: "code", text: lines.join("\n") }
}

function quote(source: Lines): Block {
  const lines = take(source, at => QUOTE.test(source.lines[at])).map(line => line.replace(QUOTE, ""))
  const rtl = leansRight(lines.join("\n"), source.rtl)
  return { kind: "quote", blocks: blocksOf(lines, rtl), rtl }
}

function text(source: Lines): Block {
  const words = take(source, at => source.lines[at].trim() !== "" && !interrupts(source.lines, at)).map(line => line.trim()).join("\n")
  return { kind: "text", text: words, rtl: leansRight(words, source.rtl) }
}

function table(source: Lines): Block {
  const [head, delimiters, ...rows] = take(source, at => source.lines[at].includes("|")).map(cells)
  const fit = (row: string[]) => head.map((_, at) => row[at] ?? "")
  const everything = [head, ...rows].map(row => row.join(" ")).join("\n")
  return { kind: "table", head, align: fit(delimiters).map(alignOf), rows: rows.map(fit), rtl: leansRight(everything, source.rtl) }
}

function cells(line: string) {
  const bare = line.trim().replace(/^\|/, "").replace(/(?<!\\)\|$/, "")
  return bare.split(/(?<!\\)\|/).map(cell => cell.trim().replace(/\\\|/g, "|"))
}

function alignOf(cell: string) {
  if (/^:-+:$/.test(cell)) return "center"
  return /-:$/.test(cell) ? "end" : "start"
}

function list(source: Lines): Block {
  const [, indent, marker] = ITEM.exec(source.lines[source.at])!
  const ordered = /\d/.test(marker)
  const depth = indent.length
  const items: string[][] = []
  while (source.at < source.lines.length) {
    const line = source.lines[source.at]
    const found = ITEM.exec(line)
    const inside = /^\s*/.exec(line)![0].length > depth
    if (found && !inside) {
      if (/\d/.test(found[2]) !== ordered || RULE.test(line)) break
      items.push([found[3]])
    } else if (!line.trim() ? !goesOnAfter(source, depth) : !inside && (!source.lines[source.at - 1].trim() || interrupts(source.lines, source.at))) {
      break
    } else {
      items.at(-1)!.push(line)
    }
    source.at++
  }
  const rtl = leansRight(items.flat().join("\n"), source.rtl)
  return { kind: "list", ordered, start: parseInt(marker) || 1, items: items.map(lines => blocksOf(dedent(lines), rtl)), rtl }
}

function goesOnAfter({ lines, at }: Lines, depth: number) {
  const following = lines.slice(at).find(line => line.trim())
  if (following === undefined) return false
  return /^\s*/.exec(following)![0].length > depth || ITEM.test(following)
}

function dedent([first, ...rest]: string[]) {
  const indents = rest.filter(line => line.trim()).map(line => /^\s*/.exec(line)![0].length)
  const least = indents.length ? Math.min(...indents) : 0
  return [first, ...rest.map(line => line.slice(least))]
}
