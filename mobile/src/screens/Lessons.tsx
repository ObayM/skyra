import { useMemo } from "react"
import { Pressable, SectionList, View } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { plus } from "../cards/icons"
import type { Chat, Subject } from "../data/records"
import type { Store } from "../data/store"
import { useLessonWords } from "../lesson/words"
import { pathOf, type Finished, type Part } from "../subject/progress"
import { useSubjectWords } from "../subject/words"
import { useLook } from "../theme"
import { Button, Icon, Txt, useSide } from "../ui"
import { useWords } from "../words"

type Item = { id: string; title: string; detail: string; open: () => void }
type Props = { store: Store; onLesson: (id: string) => void; onSubject: (id: string) => void; onCourses: () => void; onNew: () => void }

const recentCount = 3

export function Lessons({ store, onLesson, onSubject, onCourses, onNew }: Props) {
  const words = useWords()
  const say = useSubjectWords()
  const { newLesson } = useLessonWords()
  const { colors } = useLook()
  const { top } = useSafeAreaInsets()
  const chats = store.chats()
  const all = store.allChats()
  const subjects = store.subjects()
  const stars = store.stars()

  const sections = useMemo(() => {
    const names = new Map(subjects.map(({ id, name }) => [id, name]))
    const ofChat = (detailed: boolean) => (chat: Chat): Item => ({ id: chat.id, title: chat.title || words.freeStudy, detail: detailed ? (names.get(chat.subject ?? "") ?? "") : "", open: () => onLesson(chat.id) })
    const ofSubject = (subject: Subject): Item => {
      const parts = (subject.lessons ?? []) as Part[]
      const { done, others } = pathOf(subject.id, parts, { chats: all, stars, finished: subject.finished as Finished | undefined })
      return { id: subject.id, title: subject.name, detail: parts.length ? say.done(done, parts.length) : say.count("lessons", others.length), open: () => onSubject(subject.id) }
    }
    const lastUsed = ({ id, created = "" }: Subject) => chats.find(chat => chat.subject === id)?.updated ?? created
    const ordered = [...subjects].sort((a, b) => (lastUsed(a) < lastUsed(b) ? 1 : -1))
    const free = chats.filter(({ subject }) => !names.has(subject ?? ""))
    return [
      { key: "recent", title: say.recent, data: chats.slice(0, recentCount).map(ofChat(true)) },
      { key: "subjects", title: say.subjects, data: ordered.map(ofSubject) },
      { key: "free", title: words.freeStudy, data: free.map(ofChat(false)) },
    ].filter(({ key, data }) => key === "subjects" || data.length)
  }, [chats, all, subjects, stars, words.freeStudy])

  return (
    <SectionList
      sections={sections}
      keyExtractor={({ id }) => id}
      contentContainerStyle={{ paddingTop: top + 20, paddingBottom: 24 }}
      stickySectionHeadersEnabled={false}
      ListHeaderComponent={
        <View style={{ paddingHorizontal: 20, gap: 16 }}>
          <Txt size={28} weight="semibold">{words.lessons}</Txt>
          <Button label={newLesson} kind="second" onPress={onNew} />
          {chats.length ? null : <Txt size={17} color={colors.second}>{words.noLessons}</Txt>}
        </View>
      }
      renderSectionHeader={({ section }) => <Txt size={13} weight="medium" color={colors.second} style={{ paddingHorizontal: 20, paddingTop: 28, paddingBottom: 6 }}>{section.title}</Txt>}
      renderSectionFooter={({ section }) => (section.key === "subjects" ? <AddCourse label={say.add} onPress={onCourses} /> : null)}
      renderItem={({ item }) => <Row {...item} />}
    />
  )
}

function Row({ title, detail, open }: Item) {
  const { colors } = useLook()
  const side = useSide()
  return (
    <Pressable accessibilityRole="button" onPress={open} style={({ pressed }) => ({ minHeight: 56, justifyContent: "center", paddingHorizontal: 20, paddingVertical: 10, backgroundColor: pressed ? colors.raised : "transparent" })}>
      <Txt size={17} lines={2} style={side}>{title}</Txt>
      {detail ? <Txt size={13} color={colors.second} lines={1} style={side}>{detail}</Txt> : null}
    </Pressable>
  )
}

function AddCourse({ label, onPress }: { label: string; onPress: () => void }) {
  const { colors } = useLook()
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => ({ minHeight: 56, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 20, backgroundColor: pressed ? colors.raised : "transparent" })}>
      <Icon path={plus} size={20} />
      <Txt size={17} color={colors.second}>{label}</Txt>
    </Pressable>
  )
}
