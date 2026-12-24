import { useMemo } from "react"
import { Alert, Pressable, SectionList, View } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import type { Chat } from "../data/records"
import type { Store } from "../data/store"
import { useLook } from "../theme"
import { Button, Txt } from "../ui"
import { useWords } from "../words"

function groupsOf(store: Store, freeStudy: string) {
  const known = store.subjects().map(({ id, name }) => ({ key: id, title: name, data: store.chats().filter(chat => chat.subject === id) }))
  const ids = new Set(known.map(({ key }) => key))
  const free = store.chats().filter(chat => !ids.has(chat.subject ?? ""))
  return [...known, { key: "free", title: freeStudy, data: free }].filter(({ data }) => data.length)
}

type Props = { store: Store; email: string; onLesson: (id: string) => void; onSignOut: () => void }

export function Lessons({ store, email, onLesson, onSignOut }: Props) {
  const words = useWords()
  const { colors } = useLook()
  const { top } = useSafeAreaInsets()
  const chats = store.chats()
  const subjects = store.subjects()
  const groups = useMemo(() => groupsOf(store, words.freeStudy), [chats, subjects, words.freeStudy])

  const confirm = () => Alert.alert(words.signOutTitle, words.signOutMore, [{ text: words.cancel }, { text: words.signOut, onPress: onSignOut }], { cancelable: true })

  return (
    <SectionList
      sections={groups}
      keyExtractor={chat => chat.id}
      contentContainerStyle={{ paddingTop: top + 20, paddingBottom: 24 }}
      stickySectionHeadersEnabled={false}
      ListHeaderComponent={<Txt size={28} weight="semibold" style={{ paddingHorizontal: 20 }}>{words.lessons}</Txt>}
      ListEmptyComponent={<Txt size={17} color={colors.second} style={{ padding: 20 }}>{words.noLessons}</Txt>}
      renderSectionHeader={({ section }) => <Txt size={13} weight="medium" color={colors.second} style={{ paddingHorizontal: 20, paddingTop: 28, paddingBottom: 6 }}>{section.title}</Txt>}
      renderItem={({ item }) => <Row chat={item} fallback={words.freeStudy} onPress={() => onLesson(item.id)} />}
      ListFooterComponent={
        <View style={{ padding: 20, paddingTop: 40, gap: 4 }}>
          <Txt size={13} color={colors.faint} style={{ textAlign: "center" }}>{email}</Txt>
          <Button label={words.signOut} kind="ghost" onPress={confirm} />
        </View>
      }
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
