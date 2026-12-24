import { useMemo } from "react"
import { StyleSheet, View } from "react-native"
import Svg, { Circle } from "react-native-svg"
import { useLook } from "../theme"
import { Txt } from "../ui"
import type { Size } from "./camera"
import { dustIn } from "./dust"
import { useInk, useSkyWords } from "./look"

export function Empty({ view }: { view: Size }) {
  const words = useSkyWords()
  const ink = useInk()
  const { colors } = useLook()
  const dust = useMemo(() => dustIn(view), [view])
  return (
    <View style={{ flex: 1, justifyContent: "flex-end", padding: 20, paddingBottom: 32 }}>
      <Svg width={view.width} height={view.height} style={StyleSheet.absoluteFill} importantForAccessibility="no-hide-descendants">
        {dust.map(({ x, y, radius, opacity }, i) => <Circle key={i} cx={x} cy={y} r={radius} fill={ink.star} opacity={opacity} />)}
      </Svg>
      <Txt size={17} color={colors.second}>{words.empty}</Txt>
    </View>
  )
}
