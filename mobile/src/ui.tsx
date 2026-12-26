import * as Haptics from "expo-haptics"
import type { ReactNode } from "react"
import { Pressable, Text, View, type StyleProp, type TextStyle, type ViewStyle } from "react-native"
import Svg, { Path } from "react-native-svg"
import { useLook } from "./theme"

const weights = { regular: "Regular", medium: "Medium", semibold: "SemiBold" }
const arabic = /[\u0600-\u06ff]/

type TxtProps = { children: string; size?: number; weight?: keyof typeof weights; color?: string; lines?: number; style?: StyleProp<TextStyle> }

export function Txt({ children, size = 16, weight = "regular", color, lines, style }: TxtProps) {
  const { colors } = useLook()
  const inArabic = arabic.test(children)
  const family = `${inArabic ? "IBMPlexSansArabic" : "Inter"}-${weights[weight]}`
  const spacing = inArabic ? 0 : size >= 24 ? -0.02 * size : -0.011 * size
  return (
    <Text numberOfLines={lines} maxFontSizeMultiplier={1.5} style={[{ fontFamily: family, fontSize: size, lineHeight: Math.round(size * (inArabic ? 1.6 : 1.4)), letterSpacing: spacing, color: color ?? colors.text }, style]}>
      {children}
    </Text>
  )
}

export const useSide = (): TextStyle => ({ textAlign: useLook().language === "ar" ? "right" : "left" })

export function Icon({ path, size = 24, color }: { path: string; size?: number; color?: string }) {
  const { colors } = useLook()
  return (
    <Svg width={size} height={size} viewBox="0 0 256 256">
      <Path d={path} fill={color ?? colors.second} />
    </Svg>
  )
}

type ButtonProps = { label: string; detail?: string; kind?: "primary" | "second" | "ghost"; disabled?: boolean; onPress: () => void; style?: StyleProp<ViewStyle> }

export function Button({ label, detail, kind = "primary", disabled, onPress, style }: ButtonProps) {
  const { colors } = useLook()
  const rest = kind === "primary" ? colors.blue : kind === "second" ? colors.raised : "transparent"
  const held = kind === "primary" ? colors.bluePressed : colors.pressed
  const ink = disabled ? colors.faint : kind === "primary" ? "#ffffff" : kind === "ghost" ? colors.second : colors.text
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={detail ? `${label}, ${detail}` : label}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [{ minHeight: 56, borderRadius: 10, paddingHorizontal: 16, alignItems: "center", justifyContent: "center", backgroundColor: disabled && kind !== "ghost" ? colors.raised : pressed ? held : rest }, style]}
    >
      <Txt size={17} weight="medium" color={ink} lines={1}>{label}</Txt>
      {detail ? <Txt size={13} color={ink} lines={1} style={{ opacity: 0.75, lineHeight: 17 }}>{detail}</Txt> : null}
    </Pressable>
  )
}

export function IconButton({ path, name, color, disabled, onPress }: { path: string; name: string; color?: string; disabled?: boolean; onPress: () => void }) {
  const { colors } = useLook()
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={name}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({ width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center", opacity: disabled ? 0.35 : 1, backgroundColor: pressed ? colors.raised : "transparent" })}
    >
      <Icon path={path} color={color} />
    </Pressable>
  )
}

export function Line() {
  const { colors } = useLook()
  return <View style={{ height: 1, backgroundColor: colors.line }} />
}

export function Progress({ share }: { share: number }) {
  const { colors } = useLook()
  return (
    <View style={{ height: 2, backgroundColor: colors.line }}>
      <View style={{ height: 2, width: `${Math.round(share * 100)}%`, backgroundColor: colors.blueText }} />
    </View>
  )
}

export function Centred({ children }: { children: ReactNode }) {
  return <View style={{ flex: 1, justifyContent: "center", paddingHorizontal: 28, gap: 14 }}>{children}</View>
}

export const buzz = {
  tick: () => Haptics.selectionAsync(),
  grab: () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light),
  right: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success),
  wrong: () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium),
}
