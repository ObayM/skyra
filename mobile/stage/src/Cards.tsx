import type { Message, Notation } from "./contract"
import { Prose } from "./Prose"
import { tell } from "./shell"
import { useWords } from "./words"

const TICK = "M229.66,77.66l-128,128a8,8,0,0,1-11.32,0l-56-56a8,8,0,0,1,11.32-11.32L96,188.69,218.34,66.34a8,8,0,0,1,11.32,11.32Z"

export function Cards({ message: { id, cards, progress = {} }, notation }: { message: Message; notation: Notation }) {
  const words = useWords()
  const { dropped = [], saved } = progress
  const rtl = notation === "ar"
  if (saved !== undefined) return saved ? <p className="quiet">{words.cardsSaved(saved)}</p> : null
  const left = cards.length - dropped.length

  return (
    <section className="framed cards">
      <header>{words.reviewCards}</header>
      {cards.map((card: any, at: number) => (
        <button key={at} role="checkbox" aria-checked={!dropped.includes(at)} aria-label={words.keepCard} onClick={() => tell({ type: "dropped", id, at })}>
          <div>
            <Prose text={card.front} rtl={rtl} />
            <Prose text={card.back} rtl={rtl} className="behind" />
          </div>
          <svg viewBox="0 0 256 256" aria-hidden="true">
            <path d={TICK} />
          </svg>
        </button>
      ))}
      <button className="save" onClick={() => tell({ type: "kept", id })}>
        {left ? words.saveCards(left) : words.noCards}
      </button>
    </section>
  )
}
