import * as Rules from "../../../app/reviews.mjs"
import type { Answer, Card, Subject } from "../data/records"
import { decksOf, inside } from "./lists"

export const enough = 20
export const ahead = 30

export type Recall = { count: number; share: number }

export function figuresOf(cards: Card[], answers: Answer[], subjects: Subject[], today: string) {
  const days: number[] = Rules.forecast(cards, today, ahead)
  const recall = (within: Answer[]): Recall => Rules.recall(within, today, ahead)
  const decks = decksOf(cards, subjects, today).map(({ id, name }) => {
    const ids = new Set(inside(cards, subjects, id).map(card => card.id))
    return { id, name, ...recall(answers.filter(answer => ids.has(answer.card))) }
  })
  return {
    days,
    most: Math.max(1, ...days),
    returning: days.reduce((sum, count) => sum + count, 0),
    recall: recall(answers),
    decks: decks.filter(({ count }) => count >= enough),
    missed: Rules.mostMissed(cards, 8) as Card[],
  }
}

export function dayAt(x: number, width: number, mirrored: boolean) {
  const at = Math.max(0, Math.min(ahead - 1, Math.floor((x / width) * ahead)))
  return mirrored ? ahead - 1 - at : at
}
