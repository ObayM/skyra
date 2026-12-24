import type { Face, Grade } from "./contract"

export type Throw = { grade: Grade; from: number; speed: number }
export type Slot = { key: number; at: number; face: Face; flipped: boolean; thrown?: Throw }
export type Deck = { cards: Face[]; now: Slot | null; next: Slot | null; gone: Slot[]; made: number }

export const emptyDeck: Deck = { cards: [], now: null, next: null, gone: [], made: 0 }

export function show(deck: Deck, cards: Face[], at: number, flipped = false): Deck {
  return fill({ ...deck, cards, next: null, now: null }, "now", at, flipped)
}

export function go(deck: Deck, cards: Face[], at: number, flipped?: boolean): Deck {
  const { now, next } = deck
  if (!now || now.at !== at || now.face.id !== cards[at]?.id) return show(deck, cards, at, flipped)
  const kept = { ...now, face: sameOr(now.face, cards[at]), flipped: flipped ?? now.flipped }
  const following = next && next.face.id === cards[at + 1]?.id ? { ...next, face: sameOr(next.face, cards[at + 1]) } : null
  return { ...deck, cards, now: kept, next: following }
}

export function deal(deck: Deck): Deck {
  return deck.now && !deck.next ? fill(deck, "next", deck.now.at + 1, false) : deck
}

export function flip(deck: Deck): Deck {
  return deck.now ? { ...deck, now: { ...deck.now, flipped: true } } : deck
}

export function leave(deck: Deck, thrown: Throw): Deck {
  if (!deck.now) return deck
  const ready = deal(deck)
  return { ...ready, now: ready.next, next: null, gone: [...deck.gone, { ...deck.now, thrown }] }
}

export function forget(deck: Deck, key: number): Deck {
  return { ...deck, gone: deck.gone.filter(slot => slot.key !== key) }
}

function fill(deck: Deck, place: "now" | "next", at: number, flipped: boolean): Deck {
  const face = deck.cards[at]
  return face ? { ...deck, [place]: { key: deck.made, at, face, flipped }, made: deck.made + 1 } : deck
}

const sameOr = (old: Face, fresh: Face) => (JSON.stringify(old) === JSON.stringify(fresh) ? old : fresh)
