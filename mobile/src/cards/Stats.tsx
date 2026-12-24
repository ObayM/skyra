import { useMemo, useState } from "react"
import { ScrollView, View, type GestureResponderEvent } from "react-native"
import * as Rules from "../../../app/reviews.mjs"
import type { Answer, Card, Subject } from "../data/records"
import { useLook } from "../theme"
import { Txt } from "../ui"
import { ahead, dayAt, enough, figuresOf } from "./figures"
import { CardRow, TopBar } from "./parts"
import { useWords } from "./words"

type Props = { cards: Card[]; answers: Answer[]; subjects: Subject[]; today: string; onBack: () => void; onCard: (id: string) => void }

export function Stats({ cards, answers, subjects, today, onBack, onCard }: Props) {
  const words = useWords()
  const { colors } = useLook()
  const figures = useMemo(() => figuresOf(cards, answers, subjects, today), [cards, answers, subjects, today])
  const { days, most, returning, recall, decks, missed } = figures
  const percent = (share: number) => Math.round(share * 100)

  return (
    <View style={{ flex: 1 }}>
      <TopBar title={words.stats} onBack={onBack} />
      {cards.length ? (
        <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 88 }}>
          <Heading>{words.nextDays}</Heading>
          <Forecast days={days} most={most} returning={returning} today={today} />
          <Heading>{words.remember}</Heading>
          <Txt size={15} color={colors.second}>{recall.count >= enough ? words.knew(percent(recall.share)) : words.tooFew(enough, recall.count)}</Txt>
          {decks.length > 1 ? decks.map(({ id, name, share }) => <Share key={id} name={name ?? words.freeStudy} percent={percent(share)} />) : null}
          {missed.length ? (
            <>
              <Heading>{words.missMost}</Heading>
              <View style={{ marginHorizontal: -20 }}>
                {missed.map(card => (
                  <CardRow key={card.id} card={card} today={today} detail={words.count("missed", card.lapses)} onPress={onCard} />
                ))}
              </View>
            </>
          ) : null}
        </ScrollView>
      ) : (
        <Txt size={17} color={colors.second} style={{ padding: 20 }}>{words.noStats}</Txt>
      )}
    </View>
  )
}

function Heading({ children }: { children: string }) {
  return <Txt size={18} weight="semibold" style={{ marginTop: 20, marginBottom: 4 }}>{children}</Txt>
}

function Forecast({ days, most, returning, today }: { days: number[]; most: number; returning: number; today: string }) {
  const words = useWords()
  const { colors, language } = useLook()
  const [width, setWidth] = useState(1)
  const [held, setHeld] = useState<number | null>(null)
  const hold = ({ nativeEvent }: GestureResponderEvent) => setHeld(dayAt(nativeEvent.locationX, width, language === "ar"))
  const dateOf = (at: number, month: "long" | "short") => (at ? words.date(Rules.after(today, at), month) : words.today)

  return (
    <View>
      <Txt size={15} color={colors.second}>{held === null ? words.count("returning", returning) : `${dateOf(held, "long")}: ${words.count("cards", days[held])}`}</Txt>
      <Txt size={12} color={colors.faint} style={{ marginTop: 12, fontVariant: ["tabular-nums"] }}>{String(most)}</Txt>
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={words.count("returning", returning)}
        onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
        onStartShouldSetResponder={() => true}
        onResponderGrant={hold}
        onResponderMove={hold}
        style={{ borderTopWidth: 1, borderColor: colors.line }}
      >
        <View pointerEvents="none" style={{ height: 128, flexDirection: "row", alignItems: "flex-end" }}>
          {days.map((count, at) => (
            <View
              key={at}
              style={{ flex: 1, marginHorizontal: 1.5, height: count ? Math.max(3, (128 * count) / most) : 0, borderTopLeftRadius: 3, borderTopRightRadius: 3, backgroundColor: held === at ? colors.blueText : colors.blue }}
            />
          ))}
        </View>
      </View>
      <View style={{ flexDirection: "row", borderTopWidth: 1, borderColor: colors.line, paddingTop: 6 }}>
        {[0, ahead / 3, (ahead * 2) / 3].map(at => (
          <Txt key={at} size={12} color={colors.faint} lines={1} style={{ flex: 1 }}>{dateOf(at, "short")}</Txt>
        ))}
      </View>
    </View>
  )
}

function Share({ name, percent }: { name: string; percent: number }) {
  const { colors } = useLook()
  return (
    <View style={{ marginTop: 14, gap: 6 }}>
      <View style={{ flexDirection: "row", gap: 12 }}>
        <Txt size={15} lines={1} style={{ flex: 1 }}>{name}</Txt>
        <Txt size={15} color={colors.second} style={{ fontVariant: ["tabular-nums"] }}>{`${percent}%`}</Txt>
      </View>
      <View style={{ height: 8, borderRadius: 4, backgroundColor: colors.raised }}>
        <View style={{ height: 8, borderRadius: 4, width: `${percent}%`, backgroundColor: colors.blue }} />
      </View>
    </View>
  )
}
