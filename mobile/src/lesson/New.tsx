import { useEffect, useState, useSyncExternalStore } from "react"
import { BackHandler, Pressable, ScrollView, View } from "react-native"
import { Chip, Chips, Input, TopBar } from "../cards/parts"
import type { Store } from "../data/store"
import type { LiveChat } from "../live/chat"
import type { Computer } from "../live/use"
import { useBottom } from "../screens/Reader"
import { useLook } from "../theme"
import { Button, Txt } from "../ui"
import { useWords } from "../words"
import { useLessonWords } from "./words"

type Part = { id: string; title: string }
type Props = { store: Store; computer: Computer; onOpen: (chat: LiveChat) => void; onClose: () => void }

export function New({ store, computer: { live, link }, onOpen, onClose }: Props) {
  const words = useWords()
  const say = useLessonWords()
  const { colors } = useLook()
  const bottom = useBottom()
  const { phase, subjects: there } = useSyncExternalStore(link.onState, () => link.state)
  const [subject, setSubject] = useState("")
  const [text, setText] = useState("")
  const subjects = store.subjects().filter(({ id }) => phase !== "ready" || there.includes(id))
  const parts = partsLeft(store, subject)

  useEffect(() => {
    const back = BackHandler.addEventListener("hardwareBackPress", () => (onClose(), true))
    return () => back.remove()
  }, [])

  const start = () => {
    const chat = live.start({ subject })
    chat.send(text.trim())
    onOpen(chat)
  }

  const startPart = (part: string) => {
    const chat = live.startLesson(subject, part)
    if (chat) onOpen(chat)
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.night, paddingBottom: bottom }}>
      <TopBar title={say.newLesson} onBack={onClose} />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, gap: 20 }}>
        <Chips>
          {[{ id: "", name: words.freeStudy }, ...subjects].map(({ id, name }) => (
            <Chip key={id} label={name ?? ""} chosen={subject === id} onPress={() => setSubject(id)} />
          ))}
        </Chips>
        <Input
          value={text}
          onChangeText={setText}
          multiline
          placeholder={say.whatToLearn}
          accessibilityLabel={say.whatToLearn}
          style={{ minHeight: 112, borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, padding: 16, textAlignVertical: "top" }}
        />
        {parts.length ? (
          <View>
            <Txt size={13} weight="medium" color={colors.second} style={{ paddingBottom: 6 }}>{say.fromBooks}</Txt>
            {parts.map(({ id, title }) => (
              <Pressable key={id} accessibilityRole="button" onPress={() => startPart(id)} style={({ pressed }) => ({ minHeight: 56, justifyContent: "center", marginHorizontal: -20, paddingHorizontal: 20, paddingVertical: 12, backgroundColor: pressed ? colors.raised : "transparent" })}>
                <Txt size={17} lines={2}>{title}</Txt>
              </Pressable>
            ))}
          </View>
        ) : null}
      </ScrollView>
      <View style={{ padding: 12, gap: 10, borderTopWidth: 1, borderColor: colors.line }}>
        {phase === "away" ? <Txt size={13} color={colors.second} style={{ paddingHorizontal: 8 }}>{say.away}</Txt> : null}
        <Button label={words.start} disabled={!text.trim()} onPress={start} style={{ minHeight: 60 }} />
      </View>
    </View>
  )
}

function partsLeft(store: Store, subject: string): Part[] {
  const { lessons = [] } = (store.subjects().find(({ id }) => id === subject) ?? {}) as { lessons?: Part[] }
  const started = new Set(store.allChats().filter(chat => chat.subject === subject && (chat.plan || !chat.archived)).map(chat => chat.lesson))
  return lessons.filter(({ id }) => !started.has(id))
}
