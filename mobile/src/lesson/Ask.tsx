import { useEffect, useState } from "react"
import { BackHandler, Keyboard, Pressable, View } from "react-native"
import { Input } from "../cards/parts"
import { camera } from "../photo/icons"
import { usePhotoWords } from "../photo/words"
import { barHeight, useBottom } from "../screens/Reader"
import { useLook } from "../theme"
import { Icon, IconButton, Txt } from "../ui"
import { chat, up } from "./icons"
import { useLessonWords } from "./words"

export function AskButton({ onPress }: { onPress: () => void }) {
  const { colors } = useLook()
  const words = useLessonWords()
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={words.ask}
      onPress={onPress}
      style={({ pressed }) => ({ width: 76, minHeight: 60, borderRadius: 10, alignItems: "center", justifyContent: "center", gap: 2, backgroundColor: pressed ? colors.pressed : colors.raised })}
    >
      <Icon path={chat} size={22} color={colors.text} />
      <Txt size={12} weight="medium" lines={1}>{words.ask}</Txt>
    </Pressable>
  )
}

export function PhotoButton({ onPress }: { onPress: () => void }) {
  const { colors } = useLook()
  const words = usePhotoWords()
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={words.add}
      onPress={onPress}
      style={({ pressed }) => ({ width: 76, minHeight: 60, borderRadius: 10, alignItems: "center", justifyContent: "center", gap: 2, backgroundColor: pressed ? colors.pressed : colors.raised })}
    >
      <Icon path={camera} size={22} color={colors.text} />
      <Txt size={12} weight="medium" lines={1}>{words.short}</Txt>
    </Pressable>
  )
}

type AskProps = { draft: string; hint: string; onDraft: (text: string) => void; onSend: (text: string) => void; onPhoto?: () => void; onClose: () => void }

export function Ask({ draft, hint, onDraft, onSend, onPhoto, onClose }: AskProps) {
  const { colors } = useLook()
  const words = useLessonWords()
  const photoWords = usePhotoWords()
  const bottom = useBottom()
  const [text, setText] = useState(draft)
  const ready = !!text.trim()

  useEffect(() => {
    const back = BackHandler.addEventListener("hardwareBackPress", () => (onClose(), true))
    const hidden = Keyboard.addListener("keyboardDidHide", onClose)
    return () => {
      back.remove()
      hidden.remove()
    }
  }, [])

  const change = (next: string) => {
    setText(next)
    onDraft(next)
  }

  const send = () => {
    if (!ready) return
    onDraft("")
    onSend(text.trim())
  }

  return (
    <View style={{ position: "absolute", bottom: 0, left: 0, right: 0, minHeight: barHeight + bottom, paddingBottom: bottom + 12, paddingTop: 12, paddingHorizontal: 12, flexDirection: "row", alignItems: "flex-end", gap: 8, backgroundColor: colors.night, borderTopWidth: 1, borderColor: colors.line }}>
      {onPhoto ? (
        <View style={{ height: 60, justifyContent: "center", marginHorizontal: -4 }}>
          <IconButton path={camera} name={photoWords.add} onPress={onPhoto} />
        </View>
      ) : null}
      <Input
        value={text}
        onChangeText={change}
        autoFocus
        multiline
        placeholder={hint}
        accessibilityLabel={hint}
        style={{ flex: 1, minHeight: 60, maxHeight: 168, borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, paddingHorizontal: 16, paddingVertical: 17, textAlignVertical: "center" }}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={words.send}
        disabled={!ready}
        onPress={send}
        style={({ pressed }) => ({ width: 60, height: 60, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: !ready ? colors.raised : pressed ? colors.bluePressed : colors.blue })}
      >
        <Icon path={up} size={24} color={ready ? "#ffffff" : colors.faint} />
      </Pressable>
    </View>
  )
}
