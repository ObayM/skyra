import { useCallback, useEffect, useMemo, useState } from "react"
import { View } from "react-native"
import type { Removed, Store } from "../data/store"
import { dailyLimit, today } from "../session"
import { useBack } from "./back"
import type { Opened } from "./CardPage"
import { Decks } from "./Decks"
import { all, free, inside, nextReviews } from "./lists"
import { List } from "./List"
import { ReviewBar, UndoLine } from "./parts"
import { Stats } from "./Stats"

type Place = { kind: "decks" } | { kind: "deck"; id: string } | { kind: "stats" }
type Props = { store: Store; active: boolean; onReview: (ids?: string[]) => void; onOpen: (opened: Opened) => void }

const undoTime = 10_000

export function Cards({ store, active, onReview, onOpen }: Props) {
  const [place, setPlace] = useState<Place>({ kind: "decks" })
  const [removed, setRemoved] = useState<Removed | null>(null)
  const cards = store.cards()
  const subjects = store.subjects()
  const day = today()
  const limit = dailyLimit(store)
  const deck = place.kind === "deck" ? place.id : all
  const within = useMemo(() => inside(cards, subjects, deck), [cards, subjects, deck])
  const next = useMemo(() => nextReviews(cards, within, day, limit), [cards, within, day, limit])

  const home = () => setPlace({ kind: "decks" })
  useBack(active && place.kind !== "decks", home)

  useEffect(() => {
    if (!removed) return
    const timer = setTimeout(() => setRemoved(null), undoTime)
    return () => clearTimeout(timer)
  }, [removed])

  const undo = () => {
    if (removed) store.restore(removed)
    setRemoved(null)
  }

  const open = useCallback((id: string | null, subject = "") => onOpen({ id, subject, onRemove: gone => setRemoved(store.remove(gone)) }), [store, onOpen])
  const add = () => open(null, deck === all ? (store.chats()[0]?.subject ?? "") : deck === free ? "" : deck)

  return (
    <View style={{ flex: 1 }}>
      <View style={{ flex: 1 }}>
        {place.kind === "decks" ? <Decks cards={cards} subjects={subjects} today={day} onDeck={id => setPlace({ kind: "deck", id })} onStats={() => setPlace({ kind: "stats" })} onAdd={add} /> : null}
        {place.kind === "deck" ? <List key={deck} deck={deck} cards={within} subjects={subjects} today={day} onBack={home} onCard={open} onAdd={add} /> : null}
        {place.kind === "stats" ? <Stats cards={cards} answers={store.answers()} subjects={subjects} today={day} onBack={home} onCard={open} /> : null}
        {removed ? <UndoLine onUndo={undo} /> : null}
      </View>
      {place.kind === "stats" ? null : <ReviewBar count={next.length} onPress={() => onReview(next)} />}
    </View>
  )
}
