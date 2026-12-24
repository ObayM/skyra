import { memo } from "react"
import { View } from "react-native"
import Animated, { interpolate, useAnimatedStyle, type SharedValue } from "react-native-reanimated"
import { useLook } from "../theme"
import { Txt } from "../ui"
import { titlesFrom, type Label } from "./labels"
import { useInk } from "./look"

const besideStars = 2

function Name({ label, scale }: { label: Label; scale: SharedValue<number> }) {
  const { colors } = useLook()
  const { x, y, width, height, offset, from, kind, text } = label
  const subject = kind === "subject"

  const style = useAnimatedStyle(() => {
    const now = scale.value
    if (now < from) return { opacity: 0, transform: [{ translateY: 0 }, { scale: 0 }] }
    const below = subject ? interpolate(now, [titlesFrom * 0.92, titlesFrom], [besideStars, offset], "clamp") : offset
    return {
      opacity: from ? Math.min(1, (now / from - 1) * 10) : 1,
      transform: [{ translateY: below / now + (height / 2) * (1 / now - 1) }, { scale: 1 / now }],
    }
  })

  return (
    <Animated.View style={[{ position: "absolute", left: x - width / 2, top: y, width, height, justifyContent: "center" }, style]}>
      <Txt size={subject ? 14 : 13} weight={subject ? "medium" : "regular"} color={subject ? colors.text : colors.second} lines={1} style={{ textAlign: "center" }}>{text}</Txt>
    </Animated.View>
  )
}

export const Names = memo(function Names({ labels, scale }: { labels: Label[]; scale: SharedValue<number> }) {
  return labels.map(label => (label.text ? <Name key={label.key} label={label} scale={scale} /> : null))
})

const ring = 30

export function Ring({ x, y, scale }: { x: number; y: number; scale: SharedValue<number> }) {
  const ink = useInk()
  const style = useAnimatedStyle(() => ({ transform: [{ scale: 1 / scale.value }] }))
  return (
    <Animated.View style={[{ position: "absolute", left: x - ring / 2, top: y - ring / 2, width: ring, height: ring }, style]}>
      <View style={{ flex: 1, borderRadius: ring / 2, borderWidth: 1.5, borderColor: ink.star, opacity: 0.6 }} />
    </Animated.View>
  )
}
