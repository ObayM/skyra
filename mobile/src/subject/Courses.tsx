import { useEffect, useState } from "react"
import { ActivityIndicator, BackHandler, Pressable, ScrollView, View } from "react-native"
import { troubleOf } from "../../../helper/src/courses.ts"
import { chaptersOf } from "../../../app/trail.mjs"
import { TopBar } from "../cards/parts"
import type { Course, Library } from "../live/library"
import { useBottom } from "../screens/Reader"
import { useLook } from "../theme"
import { Button, Txt } from "../ui"
import { useWords } from "../words"
import { useSubjectWords } from "./words"

type Props = { library: Library; onAdded: (subject: string) => void; onClose: () => void }

export function Courses({ library, onAdded, onClose }: Props) {
  const words = useWords()
  const say = useSubjectWords()
  const { colors, language } = useLook()
  const bottom = useBottom()
  const [courses, setCourses] = useState<Course[] | null>(() => library.courses.saved())
  const [problem, setProblem] = useState("")

  useEffect(() => {
    const back = BackHandler.addEventListener("hardwareBackPress", () => (onClose(), true))
    return () => back.remove()
  }, [])

  const load = () => {
    setProblem("")
    library.courses.list().then(setCourses, error => setProblem(troubleOf(error)))
  }

  useEffect(load, [])

  const stuck = !courses && problem
  const said = stuck ? say.problems[problem] : courses && !courses.length ? say.empty : say.pick
  const mineFirst = [...(courses ?? [])].sort((one, other) => Number(other.lang === language) - Number(one.lang === language))
  const fields = [...new Set(mineFirst.map(({ subject }) => subject))]

  return (
    <View style={{ flex: 1, backgroundColor: colors.night, paddingBottom: bottom }}>
      <TopBar title={say.courses} onBack={onClose} />
      <ScrollView contentContainerStyle={{ paddingTop: 8, paddingBottom: 24 }}>
        <Txt size={17} color={colors.second} style={{ paddingHorizontal: 20 }}>{said}</Txt>
        {!courses && !problem ? <ActivityIndicator color={colors.second} style={{ alignSelf: "flex-start", margin: 20 }} /> : null}
        {fields.map(field => (
          <View key={field}>
            <Txt size={13} weight="medium" color={colors.second} style={{ paddingHorizontal: 20, paddingTop: 28, paddingBottom: 6 }}>{say.fields[field] ?? field}</Txt>
            {mineFirst.filter(({ subject }) => subject === field).map(course => (
              <Pressable key={course.id} accessibilityRole="button" onPress={() => onAdded(library.add(course))} style={({ pressed }) => ({ minHeight: 60, justifyContent: "center", paddingHorizontal: 20, paddingVertical: 10, backgroundColor: pressed ? colors.raised : "transparent" })}>
                <Txt size={17} lines={2}>{course.name}</Txt>
                <Txt size={13} color={colors.second}>{say.both(say.count("lessons", course.lessons.length), say.count("chapters", chaptersOf(course.lessons).length))}</Txt>
              </Pressable>
            ))}
          </View>
        ))}
      </ScrollView>
      {stuck ? (
        <View style={{ padding: 12, borderTopWidth: 1, borderColor: colors.line }}>
          <Button label={words.tryAgain} onPress={load} style={{ minHeight: 60 }} />
        </View>
      ) : null}
    </View>
  )
}
