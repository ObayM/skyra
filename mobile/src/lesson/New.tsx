import { useEffect, useState, useSyncExternalStore } from "react"
import { BackHandler, Image, Pressable, ScrollView, View } from "react-native"
import { Chip, Chips, Input, TopBar } from "../cards/parts"
import type { Store } from "../data/store"
import type { LiveChat } from "../live/chat"
import type { Computer } from "../live/use"
import { close } from "../icons"
import { camera } from "../photo/icons"
import { keep, type Taken } from "../photo/image"
import { TakePhoto } from "../photo/TakePhoto"
import { usePhotoWords } from "../photo/words"
import { useBottom } from "../screens/Reader"
import { useLook } from "../theme"
import { Icon, IconButton, Button, Txt } from "../ui"
import { useWords } from "../words"
import { useLessonWords } from "./words"

type Part = { id: string; title: string }
type Props = { store: Store; computer: Computer; withPhoto: boolean; at?: string; onOpen: (chat: LiveChat) => void; onClose: () => void }

export function New({ store, computer: { live, link }, withPhoto, at = "", onOpen, onClose }: Props) {
  const words = useWords()
  const say = useLessonWords()
  const photoWords = usePhotoWords()
  const { colors } = useLook()
  const bottom = useBottom()
  const { phase, subjects: there } = useSyncExternalStore(link.onState, () => link.state)
  const [subject, setSubject] = useState(at)
  const [text, setText] = useState("")
  const [taking, setTaking] = useState(withPhoto)
  const [taken, setTaken] = useState<Taken | null>(null)
  const [starting, setStarting] = useState(false)
  const subjects = store.subjects().filter(({ id }) => phase !== "ready" || there.includes(id) || id === at)
  const parts = partsLeft(store, subject)

  useEffect(() => {
    if (taking) return
    const back = BackHandler.addEventListener("hardwareBackPress", () => (onClose(), true))
    return () => back.remove()
  }, [taking])

  const start = async () => {
    setStarting(true)
    try {
      const photo = taken ? await keep(store, taken) : undefined
      const chat = live.start({ subject })
      onOpen(chat)
      chat.send(text.trim(), undefined, photo)
    } finally {
      setStarting(false)
    }
  }

  const startPart = (part: string) => {
    const chat = live.startLesson(subject, part)
    if (chat) onOpen(chat)
  }

  const use = (next: Taken) => {
    setTaken(next)
    setTaking(false)
  }

  if (taking) return <TakePhoto working={false} label={photoWords.use} onDone={use} onClose={() => (withPhoto && !taken ? onClose() : setTaking(false))} />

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
        {taken ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <Image source={{ uri: taken.uri }} style={{ height: 96, aspectRatio: Math.max(0.6, Math.min(2, taken.width / taken.height)), borderRadius: 10 }} />
            <Txt size={15} color={colors.second} style={{ flex: 1 }}>{taken.working ? photoWords.working : photoWords.problem}</Txt>
            <IconButton path={close} name={photoWords.remove} onPress={() => setTaken(null)} />
          </View>
        ) : (
          <Pressable accessibilityRole="button" onPress={() => setTaking(true)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 56, marginHorizontal: -20, paddingHorizontal: 20, backgroundColor: pressed ? colors.raised : "transparent" })}>
            <Icon path={camera} />
            <Txt size={17}>{photoWords.add}</Txt>
          </Pressable>
        )}
        {parts.length && !taken ? (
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
        {phase === "away" && !live.canAnswer() ? <Txt size={13} color={colors.second} style={{ paddingHorizontal: 8 }}>{say.away}</Txt> : null}
        <Button label={words.start} disabled={starting || !(text.trim() || taken)} onPress={start} style={{ minHeight: 60 }} />
      </View>
    </View>
  )
}

function partsLeft(store: Store, subject: string): Part[] {
  const { lessons = [] } = (store.subjects().find(({ id }) => id === subject) ?? {}) as { lessons?: Part[] }
  const started = new Set(store.allChats().filter(chat => chat.subject === subject && (chat.plan || !chat.archived)).map(chat => chat.lesson))
  return lessons.filter(({ id }) => !started.has(id))
}
