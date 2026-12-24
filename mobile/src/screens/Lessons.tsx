import { useMemo } from "react"
import { Pressable, SectionList, View } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import type { Chat } from "../data/records"
import type { Store } from "../data/store"
import { useLessonWords } from "../lesson/words"
import { useLook } from "../theme"
import { Button, Txt } from "../ui"
import { useWords } from "../words"

function groupsOf(store: Store, freeStudy: string) {
  const known = store.subjects().map(({ id, name }) => ({ key: id, title: name, data: store.chats().filter(chat => chat.subject === id) }))
  const ids = new Set(known.map(({ key }) => key))
  const free = store.chats().filter(chat => !ids.has(chat.subject ?? ""))
  return [...known, { key: "free", title: freeStudy, data: free }].filter(({ data }) => data.length)
}

type Props = { store: Store; onLesson: (id: string) => void; onNew: () => void }

export function Lessons({ store, onLesson, onNew }: Props) {
  const words = useWords()
  const { newLesson } = useLessonWords()
  const { colors } = useLook()
  const { top } = useSafeAreaInsets()
  const chats = store.chats()
  const subjects = store.subjects()
  const groups = useMemo(() => groupsOf(store, words.freeStudy), [chats, subjects, words.freeStudy])

  return (
    <SectionList
      sections={groups}
      keyExtractor={chat => chat.id}
      contentContainerStyle={{ paddingTop: top + 20, paddingBottom: 24 }}
      stickySectionHeadersEnabled={false}
      ListHeaderComponent={
        <View style={{ paddingHorizontal: 20, gap: 16 }}>
          <Txt size={28} weight="semibold">{words.lessons}</Txt>
          <Button label={newLesson} kind="second" onPress={onNew} />
        </View>
      }
      ListEmptyComponent={<Txt size={17} color={colors.second} style={{ padding: 20 }}>{words.noLessons}</Txt>}
      renderSectionHeader={({ section }) => <Txt size={13} weight="medium" color={colors.second} style={{ paddingHorizontal: 20, paddingTop: 28, paddingBottom: 6 }}>{section.title}</Txt>}
      renderItem={({ item }) => <Row chat={item} fallback={words.freeStudy} onPress={() => onLesson(item.id)} />}
    />
  )
}

function Row({ chat, fallback, onPress }: { chat: Chat; fallback: string; onPress: () => void }) {
  const { colors } = useLook()
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => ({ minHeight: 56, justifyContent: "center", paddingHorizontal: 20, paddingVertical: 12, backgroundColor: pressed ? colors.raised : "transparent" })}>
      <Txt size={17} lines={2}>{chat.title || fallback}</Txt>
    </Pressable>
  )
}
