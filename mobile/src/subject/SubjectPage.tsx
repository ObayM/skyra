import { useEffect, useMemo } from "react"
import { BackHandler, Pressable, SectionList, View } from "react-native"
import { TopBar } from "../cards/parts"
import { readable } from "../cards/readable"
import type { Chat, Subject } from "../data/records"
import type { Store } from "../data/store"
import { useLessonWords } from "../lesson/words"
import type { LiveChat } from "../live/chat"
import type { Computer } from "../live/use"
import { useBottom } from "../screens/Reader"
import { useLook } from "../theme"
import { Button, Txt } from "../ui"
import { useWords } from "../words"
import { pathOf, progressOf, skillsOf, unitsOf, type Finished, type Part, type Row } from "./progress"
import { useSubjectWords } from "./words"

type Shown = Subject & { lessons?: Part[]; mathly?: { course: string }; finished?: Finished }
type Item = { id: string; title: string; detail: string; lit: number; total: number; open: () => void }
type Props = { store: Store; computer: Computer; id: string; covered: boolean; onLesson: (id: string) => void; onOpen: (chat: LiveChat) => void; onNew: () => void; onClose: () => void }

export function SubjectPage({ store, computer: { live, library }, id, covered, onLesson, onOpen, onNew, onClose }: Props) {
  const words = useWords()
  const say = useSubjectWords()
  const { newLesson } = useLessonWords()
  const { colors } = useLook()
  const bottom = useBottom()
  const chats = store.allChats()
  const stars = store.stars()
  const subject = store.subjects().find(known => known.id === id) as Shown | undefined
  const parts = subject?.lessons ?? []
  const course = subject?.mathly?.course
  const path = useMemo(() => pathOf(id, parts, { chats, stars, finished: subject?.finished }), [id, parts, chats, stars, subject?.finished])

  useEffect(() => {
    if (course) library.refresh(course).catch(() => {})
  }, [id, course])

  useEffect(() => {
    if (covered) return
    const back = BackHandler.addEventListener("hardwareBackPress", () => (onClose(), true))
    return () => back.remove()
  }, [covered])

  const start = ({ part }: Row) => {
    const chat = live.startLesson(id, part.id)
    if (chat) onOpen(chat)
  }

  const about = ({ file, from, to, summary }: Part) => (file && from && to ? say.pages(from, to) : readable(summary ?? ""))
  const ofRow = (row: Row): Item => ({ id: row.id, title: readable(row.part.title), detail: about(row.part), lit: row.lit, total: row.total, open: () => start(row) })
  const skills = useMemo(() => skillsOf(stars), [stars])
  const ofChat = (chat: Chat): Item => ({ id: chat.id, title: chat.title || words.freeStudy, detail: "", ...progressOf(chat, skills), open: () => onLesson(chat.id) })

  const sections = [
    ...unitsOf(path.rows).map(({ data, ...unit }) => ({ ...unit, data: data.map(ofRow) })),
    { key: "others", title: parts.length ? say.other : "", data: path.others.map(ofChat) },
  ].filter(({ data }) => data.length)
  const done = parts.length ? say.done(path.done, parts.length) : ""
  const lit = path.stars ? say.count("stars", path.stars) : ""
  const { next } = path

  return (
    <View style={{ flex: 1, backgroundColor: colors.night, paddingBottom: bottom }}>
      <TopBar title={subject?.name ?? ""} onBack={onClose} />
      <SectionList
        sections={sections}
        keyExtractor={item => item.id}
        stickySectionHeadersEnabled={false}
        contentContainerStyle={{ paddingBottom: 24 }}
        ListHeaderComponent={
          <View style={{ paddingHorizontal: 20, paddingTop: 4, gap: 16 }}>
            {done || lit ? <Txt size={15} color={colors.second}>{done && lit ? say.both(done, lit) : done || lit}</Txt> : null}
            {next ? <Button label={newLesson} kind="second" onPress={onNew} /> : null}
          </View>
        }
        ListEmptyComponent={<Txt size={17} color={colors.second} style={{ padding: 20 }}>{say.noLessons}</Txt>}
        renderSectionHeader={({ section }) => (section.title ? <Txt size={13} weight="medium" color={colors.second} style={{ paddingHorizontal: 20, paddingTop: 28, paddingBottom: 6 }}>{section.title}</Txt> : <View style={{ height: 16 }} />)}
        renderItem={({ item }) => <LessonRow {...item} />}
      />
      <View style={{ padding: 12, borderTopWidth: 1, borderColor: colors.line }}>
        {next ? (
          <Button label={next.chat ? words.continueLesson : say.startLesson} detail={readable(next.part.title)} onPress={() => start(next)} style={{ minHeight: 60 }} />
        ) : (
          <Button label={newLesson} onPress={onNew} style={{ minHeight: 60 }} />
        )}
      </View>
    </View>
  )
}

function LessonRow({ title, detail, lit, total, open }: Item) {
  const { tally } = useSubjectWords()
  const { colors } = useLook()
  const shown = tally(lit, total)
  return (
    <Pressable accessibilityRole="button" onPress={open} style={({ pressed }) => ({ minHeight: 60, flexDirection: "row", alignItems: "center", gap: 16, paddingHorizontal: 20, paddingVertical: 10, backgroundColor: pressed ? colors.raised : "transparent" })}>
      <View style={{ flex: 1 }}>
        <Txt size={17} lines={2}>{title}</Txt>
        {detail ? <Txt size={13} color={colors.second} lines={1}>{detail}</Txt> : null}
      </View>
      {shown ? <Txt size={13} color={lit ? colors.gold : colors.faint}>{shown}</Txt> : null}
    </Pressable>
  )
}
