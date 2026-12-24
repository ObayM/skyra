import { useMemo, useState } from "react"
import * as Rules from "../../app/reviews.mjs"
import type { Card, Grade } from "./data/records"
import type { Store } from "./data/store"

type Effect = { flipped: boolean; answer?: string; skip?: { id: string; skipped: string } }
type Session = { waiting: string[]; repeats: string[]; total: number; firstTime: number; past: { before: Session; effect: Effect }[] }

export const dailyLimit = (store: Store) => Number(store.setting("dailyReviews")) || 20
export const today = () => Rules.dayOf(new Date()) as string
export const dueCards = (store: Store) => Rules.due(store.cards(), today()) as Card[]
export const queue = (store: Store) => dueCards(store).slice(0, Math.max(0, dailyLimit(store) - Rules.reviewedOn(store.cards(), today())))

const idsOf = (cards: Card[]) => cards.map(card => card.id)
const begin = (ids: string[]): Session => Rules.begin(ids)

export function useSession(store: Store, ids?: string[]) {
  const [session, setSession] = useState(() => begin(ids ?? idsOf(queue(store))))
  const [flipped, setFlipped] = useState(false)
  const id: string = Rules.current(session)
  const card = id ? store.card(id) : null
  const repeating: boolean = Rules.repeating(session)
  const done = session.past.filter(({ effect }) => effect.answer).map(({ before }) => Rules.current(before) as string)
  const days: number[] = useMemo(() => (card ? Rules.choices(card, today()) : [1, 1, 1, 1]), [id, session.past.length])

  const move = (next: Session, answerToo = false) => {
    setSession(next)
    setFlipped(answerToo)
  }

  return {
    session,
    card,
    flipped,
    repeating,
    days,
    order: [...done, ...session.waiting, ...session.repeats],
    at: done.length,
    left: session.waiting.length + session.repeats.length,
    flip: () => setFlipped(true),
    grade(value: Grade) {
      if (!card) return
      const answer = store.grade(id, value, repeating ? 1 : days[value - 1], repeating)
      move(Rules.answered(session, value, { answer, flipped: true }))
    },
    skip() {
      if (!card) return
      const before = { id, skipped: card.skipped ?? "" }
      store.change(id, { skipped: today() })
      move(Rules.dropped(session, { skip: before, flipped }))
    },
    undo() {
      const last = session.past.at(-1)?.effect
      if (!last) return
      if (last.answer) store.ungrade(last.answer)
      else if (last.skip) store.change(last.skip.id, { skipped: last.skip.skipped })
      move(Rules.undone(session), last.flipped)
    },
    more: () => move(begin(idsOf(dueCards(store).slice(0, dailyLimit(store))))),
  }
}
