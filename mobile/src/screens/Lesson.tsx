import { useEffect, useMemo, useState } from "react"
import { View } from "react-native"
import type { Store } from "../data/store"
import { lessonNotation } from "../notation"
import { withPictures } from "../pictures"
import { keepStep, lastStep } from "../place"
import { useStage } from "../stage"
import { stepsOf } from "../steps.mjs"
import { Button } from "../ui"
import { useWords } from "../words"
import { Bar, Header } from "./Reader"

export function Lesson({ store, id, onClose }: { store: Store; id: string; onClose: () => void }) {
  const words = useWords()
  const lesson = useMemo(() => {
    const chat = store.chats().find(known => known.id === id)!
    const messages = store.chat(id)
    return { title: chat.title ?? "", steps: withPictures(store, stepsOf(messages)), notation: lessonNotation(store, chat, messages) }
  }, [id])
  const last = Math.max(0, lesson.steps.length - 1)
  const [at, setAt] = useState(() => Math.min(last, lastStep(id)))

  const arrive = (next: number) => {
    setAt(next)
    keepStep(id, next)
  }

  const post = useStage(news => {
    if (news.type === "step") arrive(news.at)
  })

  useEffect(() => post({ type: "lesson", at, ...lesson }), [id])

  const next = () => {
    if (at === last) return onClose()
    arrive(at + 1)
    post({ type: "step", at: at + 1 })
  }

  return (
    <View style={{ flex: 1 }} pointerEvents="box-none">
      <Header title={lesson.title} share={(at + 1) / (last + 1)} onClose={onClose} />
      <View style={{ flex: 1 }} pointerEvents="none" />
      <Bar>
        <Button label={at === last ? words.done : words.next} onPress={next} style={{ minHeight: 60 }} />
      </Bar>
    </View>
  )
}
