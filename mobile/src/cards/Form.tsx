import { useState } from "react"
import { ScrollView, View } from "react-native"
import type { Card, Subject } from "../data/records"
import { useLook } from "../theme"
import { Button, Txt } from "../ui"
import { bare, lookOn, withoutVersion, written, type Edit, type Part } from "./edit"
import { Chip, Chips, Input } from "./parts"
import { useWords } from "./words"

type Props = { card: Card | null; edit: Edit; at: number; subjects: Subject[]; onEdit: (edit: Edit) => void; onVersion: (at: number) => void }

export function Form({ card, edit, at, subjects, onEdit, onVersion }: Props) {
  const words = useWords()
  const { colors } = useLook()

  const side = (part: Part, label: string) => {
    const look = at === 0 ? lookOn(card, edit, part) : null
    return (
      <View>
        <Field label={label} value={edit.sides[at][part]} autoFocus={!card && part === "front"} onChange={text => onEdit(written(edit, at, part, text))} />
        {look ? <Small label={look === "scene" ? words.removeScene : words.removePicture} onPress={() => onEdit(bare(edit, part))} /> : null}
      </View>
    )
  }

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.night }} contentContainerStyle={{ padding: 20, gap: 16 }} keyboardShouldPersistTaps="handled">
      {edit.sides.length > 1 ? (
        <Chips>
          {edit.sides.map((_, index) => (
            <Chip key={index} label={words.version(index + 1)} chosen={index === at} onPress={() => onVersion(index)} />
          ))}
        </Chips>
      ) : null}
      {side("front", words.question)}
      {side("back", words.answer)}
      <Txt size={13} color={colors.faint}>{words.mathHint}</Txt>
      {at > 0 ? (
        <Small
          label={words.removeVersion}
          onPress={() => {
            onVersion(at - 1)
            onEdit(withoutVersion(edit, at))
          }}
        />
      ) : null}
      <View>
        <Txt size={13} weight="medium" color={colors.second}>{words.subject}</Txt>
        <Chips>
          {[{ id: "", name: words.freeStudy }, ...subjects].map(({ id, name }) => (
            <Chip key={id} label={name} chosen={edit.subject === id} onPress={() => onEdit({ ...edit, subject: id })} />
          ))}
        </Chips>
      </View>
    </ScrollView>
  )
}

const Small = ({ label, onPress }: { label: string; onPress: () => void }) => <Button label={label} kind="ghost" onPress={onPress} style={{ alignSelf: "flex-start", minHeight: 48, marginStart: -16 }} />

function Field({ label, value, autoFocus, onChange }: { label: string; value: string; autoFocus: boolean; onChange: (text: string) => void }) {
  const { colors } = useLook()
  const [focused, setFocused] = useState(false)
  return (
    <View style={{ gap: 6 }}>
      <Txt size={13} weight="medium" color={colors.second}>{label}</Txt>
      <Input
        multiline
        value={value}
        autoFocus={autoFocus}
        accessibilityLabel={label}
        onChangeText={onChange}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={{ minHeight: 96, padding: 14, textAlignVertical: "top", borderRadius: 10, borderWidth: 1, borderColor: focused ? colors.blueText : colors.line, backgroundColor: colors.surface }}
      />
    </View>
  )
}
