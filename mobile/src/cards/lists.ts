import * as Rules from "../../../app/reviews.mjs"
import type { Card, Subject } from "../data/records"
import { readable } from "./readable"

export const all = "all"
export const free = "free"

export type Deck = { id: string; name?: string; due: number; total: number }
export type Order = "due" | "newest" | "missed"
export const orders: Order[] = ["due", "newest", "missed"]

const byText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)

export function decksOf(cards: Card[], subjects: Subject[], today: string): Deck[] {
  const decks = new Map<string, Deck>(subjects.map(({ id, name }) => [id, { id, name, due: 0, total: 0 }]))
  const loose: Deck = { id: free, due: 0, total: 0 }
  for (const card of cards) {
    const deck = decks.get(card.subject ?? "") ?? loose
    deck.total++
    if (Rules.isDue(card, today)) deck.due++
  }
  return [...decks.values(), loose].filter(deck => deck.total)
}

export function inside(cards: Card[], subjects: Subject[], deck: string) {
  if (deck === all) return cards
  if (deck !== free) return cards.filter(card => card.subject === deck)
  const known = new Set(subjects.map(({ id }) => id))
  return cards.filter(card => !known.has(card.subject ?? ""))
}

export function nextReviews(cards: Card[], within: Card[], today: string, limit: number): string[] {
  const left = Math.max(0, limit - Rules.reviewedOn(cards, today))
  return Rules.due(within, today).slice(0, left || limit).map((card: Card) => card.id)
}

const digits = (text: string) => text.replace(/[٠-٩]/g, digit => String(digit.charCodeAt(0) - 0x660))
const searchable = (text: string): string => Rules.folded(digits(text)).replace(/[\u2066-\u2069]/g, "")

function remembered<Key extends object>(make: (key: Key) => string) {
  const known = new WeakMap<Key, string>()
  return (key: Key) => {
    if (!known.has(key)) known.set(key, make(key))
    return known.get(key)!
  }
}

export const titleOf = remembered((card: Card) => readable(card.front))

const wordsOf = remembered((card: Card) => {
  const text = [card.front, card.back, card.concept ?? ""].join("\n")
  return `${searchable(text)}\n${searchable(readable(text))}`
})

export function prepareSearch(cards: Card[], later: (work: () => void) => unknown) {
  let at = 0
  let stopped = false
  const work = () => {
    for (const card of cards.slice(at, at + 25)) wordsOf(card)
    at += 25
    if (!stopped && at < cards.length) later(work)
  }
  later(work)
  return () => void (stopped = true)
}

const sorts: Record<Order, (a: Card, b: Card) => number> = {
  due: (a, b) => byText(a.due, b.due) || byText(a.created, b.created),
  newest: (a, b) => byText(b.created, a.created),
  missed: (a, b) => b.lapses - a.lapses || byText(a.due, b.due),
}

export function listed(cards: Card[], search: string, order: Order) {
  const wanted = searchable(search)
  return cards.filter(card => !wanted || wordsOf(card).includes(wanted)).sort(sorts[order])
}

export function daysUntil(card: Card, today: string): number {
  return Rules.isDue(card, today) ? 0 : Math.max(1, Rules.between(today, card.due))
}
