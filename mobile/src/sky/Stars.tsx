import { memo, useEffect, type ReactNode } from "react"
import { Image, View } from "react-native"
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from "react-native-reanimated"
import type { Chart, ChartLine, ChartStar } from "./chart"
import { useInk, type Ink } from "./look"
import { hash } from "./shape"

const sparkle = require("./sparkle.png")

type DotProps = { x: number; y: number; size: number; color: string; opacity: number }

export function Sparkle({ x, y, size, color, opacity }: DotProps) {
  return <Image source={sparkle} fadeDuration={0} tintColor={color} style={{ position: "absolute", left: x - size / 2, top: y - size / 2, width: size, height: size, opacity }} />
}

function Dot({ x, y, size, color, opacity }: DotProps) {
  return <View style={{ position: "absolute", left: x - size / 2, top: y - size / 2, width: size, height: size, borderRadius: size / 2, backgroundColor: color, opacity }} />
}

function Edge({ line, width, color }: { line: ChartLine; width: number; color: string }) {
  const { x, y, length, angle, opacity } = line
  return <View style={{ position: "absolute", left: x - length / 2, top: y - width / 2, width: length, height: width, borderRadius: width / 2, backgroundColor: color, opacity, transform: [{ rotate: `${angle}rad` }] }} />
}

function Twinkle({ delay, children }: { delay: number; children: ReactNode }) {
  const light = useSharedValue(1)
  const style = useAnimatedStyle(() => ({ opacity: light.value }))
  useEffect(() => {
    const fade = { duration: 2400, easing: Easing.inOut(Easing.sin) }
    light.value = withDelay(delay, withRepeat(withSequence(withTiming(0.3, fade), withTiming(1, fade)), -1))
    return () => cancelAnimation(light)
  }, [delay])
  return <Animated.View style={style}>{children}</Animated.View>
}

function Mark({ star, thickness, ink, motion }: { star: ChartStar; thickness: number; ink: Ink; motion: boolean }) {
  const Shape = star.sparkle ? Sparkle : Dot
  const mark = <Shape x={star.x} y={star.y} size={star.size * thickness} color={star.star.held ? ink.held : ink.star} opacity={star.opacity} />
  return star.twinkles && motion ? <Twinkle delay={hash(star.star.skill) % 4000}>{mark}</Twinkle> : mark
}

export const Stars = memo(function Stars({ chart, thickness, motion }: { chart: Chart; thickness: number; motion: boolean }) {
  const ink = useInk()
  return (
    <View collapsable={false} style={{ width: chart.width, height: chart.height }}>
      {chart.lines.map((line, i) => <Edge key={`line${i}`} line={line} width={0.8 * thickness} color={ink.line} />)}
      {chart.specks.map(({ x, y, size, opacity }, i) => <Dot key={`speck${i}`} x={x} y={y} size={size * thickness} color={ink.star} opacity={opacity} />)}
      {chart.stars.map((star, i) => <Mark key={`star${i}`} star={star} thickness={thickness} ink={ink} motion={motion} />)}
    </View>
  )
})
