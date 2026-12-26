import { memo, useEffect, useMemo, useState } from "react"
import { ActivityIndicator, BackHandler, Pressable, ScrollView, useWindowDimensions, View } from "react-native"
import { troubleOf } from "../../../helper/src/courses.ts"
import { courseLessons } from "../../../app/lesson.mjs"
import { chaptersOf } from "../../../app/trail.mjs"
import { Chip, Chips, TopBar } from "../cards/parts"
import type { Store } from "../data/store"
import type { Course, Library } from "../live/library"
import { useBottom } from "../screens/Reader"
import { useLook } from "../theme"
import { Button, Txt } from "../ui"
import { useWords } from "../words"
import { pathOf, trailOf, type Finished, type Part, type Step } from "./progress"
import { Trail, useTrail } from "./Trail"
import { useSubjectWords } from "./words"

type Props = { store: Store; library: Library; covered: boolean; onOpen: (course: Course) => void; onClose: () => void }

const names = { ar: "العربية", en: "English" }
const fields = ["physics", "chemistry", "math"]

export const Courses = memo(Page, (before, after) => before.covered && after.covered)

function Page({ store, library, covered, onOpen, onClose }: Props) {
  const words = useWords()
  const say = useSubjectWords()
  const { colors, language } = useLook()
  const bottom = useBottom()
  const [courses, setCourses] = useState<Course[] | null>(() => library.courses.saved())
  const [problem, setProblem] = useState("")
  const [chosen, setChosen] = useState("")
  const chats = store.allChats()
  const stars = store.stars()
  const subjects = store.subjects()

  useEffect(() => {
    if (covered) return
    const back = BackHandler.addEventListener("hardwareBackPress", () => (onClose(), true))
    return () => back.remove()
  }, [covered])

  const load = () => {
    setProblem("")
    library.courses.list().then(setCourses, error => setProblem(troubleOf(error)))
  }

  useEffect(load, [])

  const shelves = useMemo(() => new Map((courses ?? []).map(course => {
    const held = library.holding(course.id)
    const parts = courseLessons(course) as Part[]
    return [course.id, trailOf(pathOf(held?.id ?? "", parts, { chats, stars, finished: held?.finished as Finished | undefined }).rows)]
  })), [courses, chats, stars, subjects])

  const stuck = !courses && problem
  const said = stuck ? say.problems[problem] : courses && !courses.length ? say.empty : say.pick
  const languages = (["ar", "en"] as const).filter(id => courses?.some(({ lang }) => lang === id))
  const teaching = store.setting("language") || "follow"
  const wanted = chosen || (teaching === "follow" ? store.chats().find(chat => chat.language)?.language || language : teaching)
  const shown = languages.find(id => id === wanted) ?? languages[0]
  const most = Math.max(1, ...[...shelves.values()].map(({ length }) => length))

  return (
    <View style={{ flex: 1, backgroundColor: colors.night, paddingBottom: bottom }}>
      <TopBar title={say.courses} onBack={onClose} />
      <ScrollView contentContainerStyle={{ paddingTop: 8, paddingBottom: 32 }}>
        <Txt size={17} color={colors.second} style={{ paddingHorizontal: 20 }}>{said!}</Txt>
        {languages.length > 1 ? (
          <View style={{ paddingHorizontal: 20, paddingTop: 12 }}>
            <Chips>{languages.map(id => <Chip key={id} label={names[id]} chosen={id === shown} onPress={() => setChosen(id)} />)}</Chips>
          </View>
        ) : null}
        {!courses && !problem ? <ActivityIndicator color={colors.second} style={{ alignSelf: "flex-start", margin: 20 }} /> : null}
        {fields.map(field => {
          const entries = (courses ?? []).filter(({ subject, lang }) => subject === field && lang === shown)
          if (!entries.length) return null
          return (
            <View key={field}>
              <Txt size={13} weight="medium" color={colors.second} style={{ paddingHorizontal: 20, paddingTop: 28, paddingBottom: 6 }}>{say.fields[field]!}</Txt>
              {entries.map(course => <CourseRow key={course.id} course={course} steps={shelves.get(course.id)!} most={most} onPress={() => onOpen(course)} />)}
            </View>
          )
        })}
      </ScrollView>
      {stuck ? (
        <View style={{ padding: 12, borderTopWidth: 1, borderColor: colors.line }}>
          <Button label={words.tryAgain} onPress={load} style={{ minHeight: 60 }} />
        </View>
      ) : null}
    </View>
  )
}

function CourseRow({ course, steps, most, onPress }: { course: Course; steps: Step[]; most: number; onPress: () => void }) {
  const words = useWords()
  const say = useSubjectWords()
  const { colors } = useLook()
  const { width: room } = useWindowDimensions()
  const width = Math.max(72, ((room - 40) * steps.length) / most)
  const drawn = { width, height: 60, size: 8 }
  const { points } = useTrail({ course: course.id, steps, ...drawn })
  const done = steps.filter(step => step.done).length
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => ({ paddingHorizontal: 20, paddingVertical: 14, gap: 8, backgroundColor: pressed ? colors.raised : "transparent" })}>
      <View>
        <Txt size={17} weight="medium" lines={2}>{course.name}</Txt>
        <View style={{ flexDirection: "row", gap: 16 }}>
          <Txt size={13} color={colors.second} style={{ flex: 1 }}>{done ? say.done(done, steps.length) : say.both(say.count("lessons", steps.length), say.count("chapters", chaptersOf(steps).length))}</Txt>
          {steps.some(step => step.done || step.begun) ? <Txt size={13} color={colors.second}>{words.continueLesson}</Txt> : null}
        </View>
      </View>
      <Trail points={points} {...drawn} />
    </Pressable>
  )
}
