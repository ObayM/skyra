import { useEffect, useMemo, useState } from "react"
import { View } from "react-native"
import type { Store } from "../data/store"
import { lessonNotation } from "../notation"
import { withPictures } from "../pictures"
import { keepStep, lastStep } from "../place"
import { useStage, type Press } from "../stage"
import { stepsOf } from "../steps.mjs"
import { Button } from "../ui"
import { useWords } from "../words"
import { Bar, Header } from "./Reader"

const labels = { check: "check", retry: "tryAgain", next: "next", done: "done", return: "toLesson" } as const

export function Lesson({ store, id, onClose }: { store: Store; id: string; onClose: () => void }) {
  const words = useWords()
  const lesson = useMemo(() => {
    const chat = store.allChats().find(known => known.id === id)!
    const messages = store.chat(id)
    return { title: chat.title ?? "", steps: withPictures(store, stepsOf(messages)), notation: lessonNotation(store, chat, messages) }
  }, [id])
  const last = Math.max(0, lesson.steps.length - 1)
  const [at, setAt] = useState(() => Math.min(last, lastStep(id)))

  const [press, setPress] = useState<Press>({ does: at === last ? "done" : "next", ready: true })

  const post = useStage(news => {
    if (news.type === "button") setPress(news)
    else if (news.type === "step") {
      setAt(news.at)
      keepStep(id, news.at)
    }
  })

  useEffect(() => post({ type: "lesson", at, ...lesson }), [id])

  return (
    <View style={{ flex: 1 }} pointerEvents="box-none">
      <Header title={lesson.title} share={(at + 1) / (last + 1)} onClose={onClose} />
      <View style={{ flex: 1 }} pointerEvents="none" />
      <Bar>
        <Button label={words[labels[press.does]]} disabled={!press.ready} onPress={press.does === "done" ? onClose : () => post({ type: "press" })} style={{ minHeight: 60 }} />
      </Bar>
    </View>
  )
}
