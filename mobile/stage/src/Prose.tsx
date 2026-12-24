import RichText from "limn/components/lesson/RichText"
import { MathNotationProvider } from "limn/engine/artex/context"
import { memo, useMemo, type ReactNode } from "react"
import { clean, isStanding, mathAt, type Math } from "./clean"
import { parse, type Block } from "./markdown"

type Props = { text: string; rtl?: boolean; className?: string }

export const Prose = memo(function Prose({ text, rtl = false, className = "" }: Props) {
  const drawn = useMemo(() => {
    const { text: words, math } = clean(text)
    return drawBlocks(parse(words, rtl), math)
  }, [text, rtl])
  return <div className={`prose ${className}`}>{drawn}</div>
})

const directionOf = (rtl: boolean) => (rtl ? "rtl" : "ltr")
const drawBlocks = (blocks: Block[], math: Math[]) => blocks.map((block, at) => <Piece key={at} block={block} math={math} />)

function Piece({ block, math }: { block: Block; math: Math[] }) {
  switch (block.kind) {
    case "rule":
      return <hr />
    case "code":
      return (
        <pre dir="ltr" className="wide">
          <code>{block.text}</code>
        </pre>
      )
    case "quote":
      return <blockquote dir={directionOf(block.rtl)}>{drawBlocks(block.blocks, math)}</blockquote>
    case "list":
      return <List block={block} math={math} />
    case "table":
      return <Table block={block} math={math} />
    case "heading":
      return <h2 dir={directionOf(block.rtl)}>{inline(block.text, math)}</h2>
    case "text":
      return <Paragraph block={block} math={math} />
  }
}

function Paragraph({ block: { text, rtl }, math }: { block: Extract<Block, { kind: "text" }>; math: Math[] }) {
  const alone = text.length === 1 ? mathAt(text, math) : undefined
  if (alone)
    return (
      <div className="display" dir={directionOf(rtl)}>
        <Formula tex={alone.tex} display />
      </div>
    )
  if (isStanding(text))
    return (
      <p dir="ltr" className="standing">
        {inline(text, math)}
      </p>
    )
  return <p dir={directionOf(rtl)}>{inline(text, math)}</p>
}

function List({ block, math }: { block: Extract<Block, { kind: "list" }>; math: Math[] }) {
  const Tag = block.ordered ? "ol" : "ul"
  return (
    <Tag dir={directionOf(block.rtl)} start={block.ordered ? block.start : undefined}>
      {block.items.map((item, at) => (
        <li key={at}>{drawBlocks(item, math)}</li>
      ))}
    </Tag>
  )
}

function Table({ block, math }: { block: Extract<Block, { kind: "table" }>; math: Math[] }) {
  const style = (at: number) => ({ textAlign: block.align[at] as "start" })
  return (
    <div className="ruled wide" dir={directionOf(block.rtl)}>
      <table>
        <thead>
          <tr>
            {block.head.map((cell, at) => (
              <th key={at} style={style(at)}>
                {inline(cell, math)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {block.rows.map((row, at) => (
            <tr key={at}>
              {row.map((cell, column) => (
                <td key={column} style={style(column)}>
                  {inline(cell, math)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

const INLINE =
  /`([^`\n]+)`|\*\*(.+?)\*\*(?!\*)|__(.+?)__|\*([^\s*](?:[^*]*[^\s*])?)\*|(?<![\p{L}\d_])_([^\s_](?:[^_]*[^\s_])?)_(?![\p{L}\d_])|!?\[([^\]\n]*)\]\([^)\n]*\)|\\([\\`*_{}[\]()#+\-.!|>~$])|([(\[«]*)([\ue000-\uf8ff])([.,،؛:;؟?!)\]»%…]*)|(\n)/gsu

function inline(text: string, math: Math[]): ReactNode[] {
  const parts: ReactNode[] = []
  let from = 0
  for (const match of text.matchAll(INLINE)) {
    const [whole, code, strong, strongToo, em, emToo, link, escaped, before, formula, after, line] = match
    const key = match.index
    if (key > from) parts.push(text.slice(from, key))
    from = key + whole.length
    const bold = strong ?? strongToo
    const slanted = em ?? emToo
    const found = formula && mathAt(formula, math)
    if (code) parts.push(<code key={key}>{code}</code>)
    else if (bold) parts.push(<strong key={key}>{inline(bold, math)}</strong>)
    else if (slanted) parts.push(<em key={key}>{inline(slanted, math)}</em>)
    else if (link !== undefined) parts.push(...inline(link, math))
    else if (escaped) parts.push(escaped)
    else if (line) parts.push(<br key={key} />)
    else if (found)
      parts.push(
        <span key={key} className="held">
          {before}
          <Formula {...found} />
          {after}
        </span>,
      )
    else parts.push(whole)
  }
  parts.push(text.slice(from))
  return parts
}

function Formula({ tex, display }: Math) {
  const drawn = <RichText>{display ? `$$${tex}$$` : `$${tex}$`}</RichText>
  return onlyArabic(tex) ? <MathNotationProvider notation="ar">{drawn}</MathNotationProvider> : drawn
}

const onlyArabic = (tex: string) => /\p{Script=Arabic}/u.test(tex) && !/[A-Za-z]/.test(tex.replace(/\\[A-Za-z]+/g, ""))
