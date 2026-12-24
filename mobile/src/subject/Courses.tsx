import { useEffect, useState, useSyncExternalStore } from "react"
import { ActivityIndicator, BackHandler, Pressable, ScrollView, View } from "react-native"
import { TopBar } from "../cards/parts"
import type { Course, Library } from "../live/library"
import { troubleOf } from "../../../helper/src/mathly.ts"
import { useBottom } from "../screens/Reader"
import { useLook } from "../theme"
import { Button, Txt } from "../ui"
import { useWords } from "../words"
import { useSubjectWords } from "./words"

type Props = { library: Library; onAdded: (subject: string) => void; onClose: () => void }

export function Courses({ library, onAdded, onClose }: Props) {
  const words = useWords()
  const say = useSubjectWords()
  const { colors } = useLook()
  const bottom = useBottom()
  const entry = useSyncExternalStore(library.onChange, library.entry)
  const [courses, setCourses] = useState<Course[] | null>(null)
  const [problem, setProblem] = useState("")
  const [adding, setAdding] = useState("")
  const signedIn = entry.phase === "in"

  useEffect(() => {
    const back = BackHandler.addEventListener("hardwareBackPress", () => (onClose(), true))
    return () => back.remove()
  }, [])

  const attempt = async (work: () => Promise<void>) => {
    setProblem("")
    await work().catch(error => setProblem(troubleOf(error)))
    setAdding("")
  }

  const load = () => attempt(async () => setCourses(await library.courses()))

  useEffect(() => {
    if (signedIn) void load()
  }, [signedIn])

  const add = (course: Course) => {
    setAdding(course.id)
    void attempt(async () => onAdded(await library.add(course)))
  }

  const trouble = problem || entry.problem || ""
  const said = trouble ? (say.problems[trouble] ?? say.problems.unknown!) : adding ? say.adding : signedIn ? (courses && !courses.length ? say.empty : say.pick) : entry.phase === "waiting" ? say.waiting : say.signInMore
  const fields = [...new Set(courses?.map(({ subject }) => subject))]

  return (
    <View style={{ flex: 1, backgroundColor: colors.night, paddingBottom: bottom }}>
      <TopBar title="Mathly" onBack={onClose} />
      <ScrollView contentContainerStyle={{ paddingTop: 8, paddingBottom: 24 }}>
        <Txt size={17} color={colors.second} style={{ paddingHorizontal: 20 }}>{said}</Txt>
        {signedIn && !courses && !trouble ? <ActivityIndicator color={colors.second} style={{ alignSelf: "flex-start", margin: 20 }} /> : null}
        {signedIn ? fields.map(field => (
          <View key={field}>
            <Txt size={13} weight="medium" color={colors.second} style={{ paddingHorizontal: 20, paddingTop: 28, paddingBottom: 6 }}>{say.fields[field] ?? field}</Txt>
            {courses!.filter(({ subject }) => subject === field).map(course => (
              <Pressable key={course.id} accessibilityRole="button" disabled={!!adding} onPress={() => add(course)} style={({ pressed }) => ({ minHeight: 60, justifyContent: "center", paddingHorizontal: 20, paddingVertical: 10, backgroundColor: pressed || adding === course.id ? colors.raised : "transparent" })}>
                <Txt size={17} lines={2}>{course.name}</Txt>
                <Txt size={13} color={colors.second}>{say.both(say.count("units", course.units), say.count("lessons", course.lessons))}</Txt>
              </Pressable>
            ))}
          </View>
        )) : null}
      </ScrollView>
      {signedIn && !(trouble && !courses) ? null : (
        <View style={{ padding: 12, borderTopWidth: 1, borderColor: colors.line }}>
          <Button label={signedIn ? words.tryAgain : say.signIn} onPress={signedIn ? load : library.signIn} style={{ minHeight: 60 }} />
        </View>
      )}
    </View>
  )
}
