import { memo, type ReactNode } from "react"
import { Pressable, TextInput, useWindowDimensions, View, type TextInputProps } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import type { Card } from "../data/records"
import { useLook } from "../theme"
import { Button, IconButton, Txt } from "../ui"
import { backward } from "./icons"
import { daysUntil, titleOf } from "./lists"
import { useWords } from "./words"

export function TopBar({ title, onBack, children }: { title: string; onBack: () => void; children?: ReactNode }) {
  const words = useWords()
  const { language } = useLook()
  const { top } = useSafeAreaInsets()
  return (
    <View style={{ paddingTop: top + 4, paddingHorizontal: 4, flexDirection: "row", alignItems: "center" }}>
      <IconButton path={backward[language]} name={words.back} onPress={onBack} />
      <Txt size={20} weight="semibold" lines={1} style={{ flex: 1, marginHorizontal: 4 }}>{title}</Txt>
      {children}
    </View>
  )
}

export function Chip({ label, chosen, onPress }: { label: string; chosen: boolean; onPress: () => void }) {
  const { colors } = useLook()
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: chosen }} onPress={onPress} style={{ minHeight: 48, maxWidth: "100%", justifyContent: "center" }}>
      {({ pressed }) => (
        <View style={{ paddingVertical: 7, paddingHorizontal: 12, borderRadius: 6, borderWidth: 1, borderColor: chosen ? colors.text : colors.line, backgroundColor: chosen ? colors.text : pressed ? colors.raised : "transparent" }}>
          <Txt size={14} weight="medium" color={chosen ? colors.night : colors.second} lines={1}>{label}</Txt>
        </View>
      )}
    </Pressable>
  )
}

export function Chips({ children }: { children: ReactNode }) {
  return <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 8 }}>{children}</View>
}

const startsArabic = (text: string) => /^[^A-Za-z\u0600-\u06ff]*[\u0600-\u06ff]/.test(text)

export function Input({ value, style, ...rest }: TextInputProps & { value: string }) {
  const { colors, theme, language } = useLook()
  const inArabic = value ? startsArabic(value) : language === "ar"
  return (
    <TextInput
      value={value}
      maxFontSizeMultiplier={1.5}
      placeholderTextColor={colors.faint}
      selectionColor={colors.blueText}
      keyboardAppearance={theme}
      style={[{ fontFamily: inArabic ? "IBMPlexSansArabic-Regular" : "Inter-Regular", fontSize: 17, textAlign: inArabic ? "right" : "left", color: colors.text }, style]}
      {...rest}
    />
  )
}

export function useRowHeight() {
  const { fontScale } = useWindowDimensions()
  return Math.round(20 + 50 * Math.max(1, Math.min(1.5, fontScale)))
}

type RowProps = { card: Card; today: string; detail?: string; inset?: number; onPress: (id: string) => void }

export const CardRow = memo(function CardRow({ card, today, detail, inset = 20, onPress }: RowProps) {
  const words = useWords()
  const { colors } = useLook()
  const height = useRowHeight()
  const days = daysUntil(card, today)
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => onPress(card.id)}
      style={({ pressed }) => ({ height, justifyContent: "center", paddingHorizontal: inset, backgroundColor: pressed ? colors.raised : "transparent" })}
    >
      <Txt size={17} lines={1}>{titleOf(card)}</Txt>
      <View style={{ flexDirection: "row", gap: 12 }}>
        <Txt size={13} color={days ? colors.second : colors.blueText} lines={1}>{words.returns(days)}</Txt>
        {detail ? <Txt size={13} color={colors.faint} lines={1} style={{ flex: 1 }}>{detail}</Txt> : null}
      </View>
    </Pressable>
  )
})

export function ReviewBar({ count, onPress }: { count: number; onPress: () => void }) {
  const words = useWords()
  const { colors } = useLook()
  if (!count) return null
  return (
    <View style={{ padding: 12, borderTopWidth: 1, borderColor: colors.line }}>
      <Button label={words.count("review", count)} onPress={onPress} style={{ minHeight: 60 }} />
    </View>
  )
}

export function UndoLine({ onUndo }: { onUndo: () => void }) {
  const words = useWords()
  const { colors } = useLook()
  return (
    <View
      accessibilityLiveRegion="polite"
      style={{ position: "absolute", bottom: 12, start: 12, end: 12, flexDirection: "row", alignItems: "center", paddingStart: 16, borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.raised }}
    >
      <Txt size={15} style={{ flex: 1 }}>{words.deleted}</Txt>
      <Button label={words.undo} kind="ghost" onPress={onUndo} />
    </View>
  )
}
