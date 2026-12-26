import { useEffect, useMemo, useState } from "react"
import { BackHandler, Pressable, SectionList, useWindowDimensions, View } from "react-native"
import { courseLessons } from "../../../app/lesson.mjs"
import { chaptersOf } from "../../../app/trail.mjs"
import { TopBar } from "../cards/parts"
import { readable } from "../cards/readable"
import type { Chat, Subject } from "../data/records"
import type { Store } from "../data/store"
import { useLessonWords } from "../lesson/words"
import type { LiveChat } from "../live/chat"
import type { Course } from "../live/library"
import type { Computer } from "../live/use"
import { useBottom } from "../screens/Reader"
import { Sparkle } from "../sky/Stars"
import { useLook } from "../theme"
import { Button, Txt } from "../ui"
import { useWords } from "../words"
import { pathOf, progressOf, skillsOf, trailOf, unitsOf, type Finished, type Part, type Row, type Step } from "./progress"
import { Trail, useTrail } from "./Trail"
import { useSubjectWords } from "./words"

type Shown = Subject & { lessons?: Part[]; mathly?: { course: string }; finished?: Finished }
type Item = { id: string; title: string; detail: string; lit: number; total: number; step?: { done: boolean; next: boolean }; open: () => void }
type Props = { store: Store; computer: Computer; id?: string; offered?: Course; covered: boolean; onLesson: (id: string) => void; onOpen: (chat: LiveChat) => void; onNew: (subject: string) => void; onClose: () => void }

export function SubjectPage({ store, computer: { live, library }, id: known, offered: opened, covered, onLesson, onOpen, onNew, onClose }: Props) {
  const words = useWords()
  const say = useSubjectWords()
  const { newLesson } = useLessonWords()
  const { colors } = useLook()
  const bottom = useBottom()
  const chats = store.allChats()
  const stars = store.stars()
  const [courses, setCourses] = useState(() => library.courses.saved())
  const offered = courses?.find(({ id }) => id === opened?.id) ?? opened
  const id = known ?? (offered && library.holding(offered.id)?.id) ?? ""
  const subject = store.subjects().find(kept => kept.id === id) as Shown | undefined
  const offer = useMemo(() => (offered ? (courseLessons(offered) as Part[]) : []), [offered])
  const parts = subject?.lessons ?? offer
  const course = subject?.mathly?.course ?? offered?.id
  const summary = course ? (offered ?? courses?.find(kept => kept.id === course))?.summary : ""
  const path = useMemo(() => pathOf(id, parts, { chats, stars, finished: subject?.finished, course: !!course }), [id, parts, chats, stars, subject?.finished, course])
  const steps = useMemo(() => trailOf(path.rows), [path])
  const [picked, setPicked] = useState("")

  useEffect(() => {
    if (course) library.refresh(course).then(setCourses, () => {})
  }, [id, course])

  useEffect(() => {
    if (covered) return
    const back = BackHandler.addEventListener("hardwareBackPress", () => (onClose(), true))
    return () => back.remove()
  }, [covered])

  const start = ({ part }: Row) => {
    setPicked("")
    const chat = live.startLesson(id || library.add(offered!), part.id)
    if (chat) onOpen(chat)
  }

  const about = ({ file, from, to, summary }: Part) => (file && from && to ? say.pages(from, to) : readable(summary ?? ""))
  const ofRow = (row: Row): Item => ({ id: row.id, title: readable(row.part.title), detail: about(row.part), lit: row.lit, total: row.total, step: course ? { done: row.done, next: row === path.next } : undefined, open: () => start(row) })
  const skills = useMemo(() => skillsOf(stars), [stars])
  const ofChat = (chat: Chat): Item => ({ id: chat.id, title: chat.title || words.freeStudy, detail: "", ...progressOf(chat, skills), open: () => onLesson(chat.id) })

  const sections = [
    ...unitsOf(path.rows).map(({ data, ...unit }) => ({ ...unit, share: course ? data.filter(row => row.done).length : 0, data: data.map(ofRow) })),
    { key: "others", share: 0, title: parts.length ? say.other : "", data: path.others.map(ofChat) },
  ].filter(({ data }) => data.length)
  const done = parts.length ? say.done(path.done, parts.length) : ""
  const lit = path.stars ? say.count("stars", path.stars) : ""
  const { next } = path
  const coming = path.rows.find(row => row.id === picked) ?? next
  const label = coming?.chat ? words.continueLesson : course && !subject ? say.startCourse : say.startLesson

  return (
    <View style={{ flex: 1, backgroundColor: colors.night, paddingBottom: bottom }}>
      <TopBar title={course ? "" : (subject?.name ?? "")} onBack={onClose} />
      <SectionList
        sections={sections}
        keyExtractor={item => item.id}
        stickySectionHeadersEnabled={false}
        contentContainerStyle={{ paddingBottom: 24 }}
        ListFooterComponent={course && id && next ? <Button label={newLesson} kind="second" onPress={() => onNew(id)} style={{ margin: 20 }} /> : undefined}
        ListHeaderComponent={course ? (
          <View style={{ paddingHorizontal: 20, paddingTop: 4, gap: 8 }}>
            <Txt size={28} weight="semibold">{subject?.name ?? offered?.name ?? ""}</Txt>
            {summary ? <Txt size={15} color={colors.second}>{summary}</Txt> : null}
            {steps.length ? <CourseSky course={course} steps={steps} picked={picked} onPick={setPicked} /> : null}
          </View>
        ) : (
          <View style={{ paddingHorizontal: 20, paddingTop: 4, gap: 16 }}>
            {done || lit ? <Txt size={15} color={colors.second}>{done && lit ? say.both(done, lit) : done || lit}</Txt> : null}
            {next ? <Button label={newLesson} kind="second" onPress={() => onNew(id)} /> : null}
          </View>
        )}
        ListEmptyComponent={<Txt size={17} color={colors.second} style={{ padding: 20 }}>{say.noLessons}</Txt>}
        renderSectionHeader={({ section }) => (section.title ? (
          <View style={{ flexDirection: "row", gap: 16, paddingHorizontal: 20, paddingTop: 28, paddingBottom: 6 }}>
            <Txt size={13} weight="medium" color={colors.second} style={{ flex: 1 }}>{section.title}</Txt>
            {section.share ? <Txt size={13} color={colors.faint}>{say.part(section.share, section.data.length)}</Txt> : null}
          </View>
        ) : <View style={{ height: 16 }} />)}
        renderItem={({ item }) => <LessonRow {...item} />}
      />
      <View style={{ padding: 12, borderTopWidth: 1, borderColor: colors.line }}>
        {coming ? (
          <Button label={label} detail={readable(coming.part.title)} onPress={() => start(coming)} style={{ minHeight: 60 }} />
        ) : (
          <Button label={newLesson} onPress={() => onNew(id || library.add(offered!))} style={{ minHeight: 60 }} />
        )}
      </View>
    </View>
  )
}

const skyHeight = 116

function CourseSky({ course, steps, picked, onPick }: { course: string; steps: Step[]; picked: string; onPick: (lesson: string) => void }) {
  const say = useSubjectWords()
  const { colors } = useLook()
  const { width: room } = useWindowDimensions()
  const drawn = { width: room - 72, height: skyHeight, size: 11 }
  const { points, at } = useTrail({ course, steps, ...drawn })
  const step = steps.find(({ id }) => id === picked)
  const done = steps.filter(step => step.done).length
  const size = done ? say.done(done, steps.length) : say.both(say.count("lessons", steps.length), say.count("chapters", chaptersOf(steps).length))
  return (
    <View style={{ marginTop: 12, padding: 15, gap: 12, borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.bar }}>
      <Pressable accessible={false} onPress={({ nativeEvent: { locationX, locationY } }) => onPick(at(locationX, locationY))}>
        <View pointerEvents="none">
          <Trail points={points} {...drawn} picked={picked} />
        </View>
      </Pressable>
      <Txt size={13} weight={step ? "medium" : "regular"} color={step ? colors.text : colors.second} lines={1}>{step ? readable(step.title) : size}</Txt>
    </View>
  )
}

function LessonRow({ title, detail, lit, total, step, open }: Item) {
  const { tally } = useSubjectWords()
  const { colors } = useLook()
  const shown = step?.done ? "" : tally(lit, total)
  return (
    <Pressable accessibilityRole="button" onPress={open} style={({ pressed }) => ({ minHeight: 60, flexDirection: "row", alignItems: "center", gap: 16, paddingHorizontal: 20, paddingVertical: 10, backgroundColor: pressed ? colors.raised : "transparent" })}>
      {step ? (
        <View style={{ width: 14, height: 14 }}>
          <Sparkle x={7} y={7} size={14} color={step.done ? colors.text : colors.faint} opacity={step.done || step.next ? 1 : 0.5} />
        </View>
      ) : null}
      <View style={{ flex: 1 }}>
        <Txt size={17} weight={step?.next ? "medium" : "regular"} color={!step || step.done || step.next ? colors.text : colors.second} lines={2}>{title}</Txt>
        {detail ? <Txt size={13} color={colors.second} lines={1}>{detail}</Txt> : null}
      </View>
      {shown ? <Txt size={13} color={lit ? colors.gold : colors.faint}>{shown}</Txt> : null}
    </Pressable>
  )
}
