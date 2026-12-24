import { useMemo } from "react"
import { Image, Pressable, View } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import type { Store } from "../data/store"
import { gear } from "../icons"
import { usePhotoWords } from "../photo/words"
import { lastStep } from "../place"
import { queue } from "../session"
import { stepsOf } from "../steps.mjs"
import type { Local } from "../live/shape"
import { useLook } from "../theme"
import { Button, IconButton, Txt } from "../ui"
import { useUpdateWords, type Updates } from "../update"
import { useWords } from "../words"

const paintings = { dark: require("../../assets/night.jpg"), light: require("../../assets/day.jpg") }

type Props = { store: Store; updates: Updates; onReview: () => void; onLesson: (id: string) => void; onPhoto: () => void; onSettings: () => void }

export function Today({ store, updates, onReview, onLesson, onPhoto, onSettings }: Props) {
  const words = useWords()
  const updateWords = useUpdateWords()
  const photoWords = usePhotoWords()
  const { top } = useSafeAreaInsets()
  const { colors, theme } = useLook()
  const hour = new Date().getHours()
  const due = queue(store).length
  const [latest, at, steps] = useMemo(() => unfinished(store), [store.chats()])
  const stars = latest ? store.stars().filter(star => star.chat === latest.id).length : 0

  return (
    <View style={{ flex: 1 }}>
      <Image source={paintings[theme]} style={{ flex: 1, width: "100%" }} resizeMode="cover" />
      <View style={{ position: "absolute", end: 8, top: top + 4 }}>
        <IconButton path={gear} name={words.settings} color="#ffffff" onPress={onSettings} />
      </View>
      <View style={{ padding: 20, gap: 4 }}>
        <Txt size={28} weight="semibold">{hour < 5 || hour >= 17 ? words.evening : hour < 12 ? words.morning : words.afternoon}</Txt>
        <Txt size={17} color={colors.second}>{due ? words.count("due", due) : words.noneDue}</Txt>
        {due ? <Button label={words.start} onPress={onReview} style={{ minHeight: 60, marginTop: 12 }} /> : null}
        {latest && steps ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => onLesson(latest.id)}
            style={({ pressed }) => ({ marginTop: 12, padding: 16, borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: pressed ? colors.raised : colors.surface, gap: 2 })}
          >
            <View style={{ flexDirection: "row", gap: 10 }}>
              <Txt size={13} color={colors.second} style={{ flex: 1 }}>{words.continueLesson}</Txt>
              {stars ? <Txt size={13} color={colors.gold}>{`${stars} ★`}</Txt> : null}
            </View>
            <Txt size={17} weight="medium" lines={2}>{latest.title || words.freeStudy}</Txt>
            <Txt size={13} color={colors.second}>{words.step(at + 1, steps)}</Txt>
          </Pressable>
        ) : null}
        <Button label={photoWords.ask} kind="second" onPress={onPhoto} style={{ marginTop: 12 }} />
        {updates.update.phase === "ready" ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12, marginTop: 8 }}>
            <Txt size={15} color={colors.second} style={{ flex: 1 }}>{updateWords.line(updates.update)}</Txt>
            <Button label={updateWords.install} kind="second" onPress={updates.install} style={{ minHeight: 48 }} />
          </View>
        ) : null}
      </View>
    </View>
  )
}

function unfinished(store: Store) {
  for (const chat of store.chats().slice(0, 10)) {
    const steps = stepsOf(store.chat(chat.id), store.local<Local>(chat.id)?.after)
    const at = lastStep(chat.id, steps)
    if (at + 1 < steps.length) return [chat, at, steps.length] as const
  }
  return [undefined, 0, 0] as const
}
