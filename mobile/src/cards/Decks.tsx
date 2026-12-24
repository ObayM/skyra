import { useMemo } from "react"
import { Pressable, ScrollView, View } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import type { Card, Subject } from "../data/records"
import { useLook } from "../theme"
import { Button, IconButton, Txt } from "../ui"
import { bars, plus } from "./icons"
import { all, decksOf } from "./lists"
import { useWords } from "./words"

type Props = { cards: Card[]; subjects: Subject[]; today: string; onDeck: (id: string) => void; onStats: () => void; onAdd: () => void }

export function Decks({ cards, subjects, today, onDeck, onStats, onAdd }: Props) {
  const words = useWords()
  const { colors } = useLook()
  const { top } = useSafeAreaInsets()
  const decks = useMemo(() => decksOf(cards, subjects, today), [cards, subjects, today])
  const due = decks.reduce((sum, deck) => sum + deck.due, 0)

  return (
    <ScrollView contentContainerStyle={{ paddingTop: top + 15, paddingBottom: 88 }}>
      <View style={{ flexDirection: "row", alignItems: "center", paddingStart: 20, paddingEnd: 8, paddingBottom: 12 }}>
        <Txt size={28} weight="semibold" style={{ flex: 1 }}>{words.cards}</Txt>
        <IconButton path={bars} name={words.stats} onPress={onStats} />
        <IconButton path={plus} name={words.addCard} onPress={onAdd} />
      </View>
      {decks.length ? (
        <>
          <Row name={words.allCards} due={due} total={cards.length} onPress={() => onDeck(all)} />
          <View style={{ height: 1, marginHorizontal: 20, marginVertical: 4, backgroundColor: colors.line }} />
          {decks.map(deck => (
            <Row key={deck.id} name={deck.name ?? words.freeStudy} due={deck.due} total={deck.total} onPress={() => onDeck(deck.id)} />
          ))}
        </>
      ) : (
        <View style={{ paddingHorizontal: 20, paddingTop: 8, gap: 20 }}>
          <Txt size={17} color={colors.second}>{words.noDecks}</Txt>
          <Button label={words.addCard} kind="second" onPress={onAdd} />
        </View>
      )}
    </ScrollView>
  )
}

function Row({ name, due, total, onPress }: { name: string; due: number; total: number; onPress: () => void }) {
  const words = useWords()
  const { colors } = useLook()
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({ minHeight: 68, paddingVertical: 10, paddingHorizontal: 20, flexDirection: "row", alignItems: "center", gap: 16, backgroundColor: pressed ? colors.raised : "transparent" })}
    >
      <View style={{ flex: 1 }}>
        <Txt size={17} weight="medium" lines={2}>{name}</Txt>
        <Txt size={13} color={colors.second}>{words.count("cards", total)}</Txt>
      </View>
      {due ? <Txt size={15} weight="semibold" color={colors.blueText} style={{ fontVariant: ["tabular-nums"] }}>{words.count("due", due)}</Txt> : null}
    </Pressable>
  )
}
