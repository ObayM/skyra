import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react"
import { FlatList, View } from "react-native"
import type { Card, Subject } from "../data/records"
import { close } from "../icons"
import { useBottom } from "../screens/Reader"
import { useLook } from "../theme"
import { Icon, IconButton, Txt } from "../ui"
import { plus, search } from "./icons"
import { all, free, listed, orders, prepareSearch, type Order } from "./lists"
import { CardRow, Chip, Chips, Input, TopBar } from "./parts"
import { useWords } from "./words"

type Props = { deck: string; cards: Card[]; subjects: Subject[]; today: string; onBack: () => void; onCard: (id: string) => void; onAdd: () => void }

export function List({ deck, cards, subjects, today, onBack, onCard, onAdd }: Props) {
  const words = useWords()
  const { colors } = useLook()
  const bottom = useBottom()
  const list = useRef<FlatList<Card>>(null)
  const [query, setQuery] = useState("")
  const [order, setOrder] = useState<Order>("due")
  const wanted = useDeferredValue(query)
  const shown = useMemo(() => listed(cards, wanted, order), [cards, wanted, order])
  const names = useMemo(() => new Map(subjects.map(({ id, name }) => [id, name])), [subjects])
  const title = deck === all ? words.allCards : deck === free ? words.freeStudy : (names.get(deck) ?? "")

  useEffect(() => prepareSearch(cards, setTimeout), [cards])

  const sort = (next: Order) => {
    setOrder(next)
    list.current?.scrollToOffset({ offset: 0, animated: false })
  }

  const detailOf = (card: Card) =>
    order === "missed" && card.lapses ? words.count("missed", card.lapses) : deck === all ? (names.get(card.subject ?? "") ?? words.freeStudy) : undefined

  const row = useCallback(({ item }: { item: Card }) => <CardRow card={item} today={today} detail={detailOf(item)} onPress={onCard} />, [today, order, deck, names, words.freeStudy, onCard])

  return (
    <View style={{ flex: 1 }}>
      <TopBar title={title} onBack={onBack}>
        <IconButton path={plus} name={words.addCard} onPress={onAdd} />
      </TopBar>
      <View style={{ marginHorizontal: 20, marginTop: 4, minHeight: 48, flexDirection: "row", alignItems: "center", paddingStart: 14, borderRadius: 10, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface }}>
        <Icon path={search} size={18} color={colors.faint} />
        <Input value={query} onChangeText={setQuery} placeholder={words.searchCards} accessibilityLabel={words.searchCards} returnKeyType="search" autoCorrect={false} style={{ flex: 1, minHeight: 48, paddingHorizontal: 10, paddingVertical: 0 }} />
        {query ? <IconButton path={close} name={words.clearSearch} onPress={() => setQuery("")} /> : null}
      </View>
      <FlatList
        ref={list}
        data={shown}
        keyExtractor={card => card.id}
        renderItem={row}
        initialNumToRender={12}
        windowSize={11}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={{ paddingBottom: bottom + 88 }}
        ListHeaderComponent={
          <View style={{ paddingHorizontal: 20, paddingVertical: 4 }}>
            <Chips>
              {orders.map(name => (
                <Chip key={name} label={words.orders[name]} chosen={order === name} onPress={() => sort(name)} />
              ))}
            </Chips>
          </View>
        }
        ListEmptyComponent={<Txt size={17} color={colors.second} style={{ paddingHorizontal: 20, paddingVertical: 12 }}>{cards.length ? words.noMatch : words.noCards}</Txt>}
      />
    </View>
  )
}
