import { useState } from "react"
import { ActivityIndicator, Image as Picture, View } from "react-native"
import { GestureDetector, GestureHandlerRootView, usePanGesture } from "react-native-gesture-handler"
import Animated, { useAnimatedStyle, useSharedValue, type SharedValue } from "react-native-reanimated"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { Chip } from "../cards/parts"
import { useLook } from "../theme"
import { Button, IconButton } from "../ui"
import { cutOf, dragged, fitted, grabbed, type Frame, type Size } from "./frame"
import { turn } from "./icons"
import { cropped, turned, type Image, type Taken } from "./image"
import { usePhotoWords } from "./words"

const margin = 20
const clearOfBackSwipe = 40

type Props = { image: Image; working: boolean; label: string; waits: boolean; onAgain: () => void; onDone: (taken: Taken) => void; onFail: () => void }

export function Crop({ image: first, working, label, waits, onAgain, onDone, onFail }: Props) {
  const words = usePhotoWords()
  const { colors } = useLook()
  const { top, bottom } = useSafeAreaInsets()
  const [image, setImage] = useState(first)
  const [mine, setMine] = useState(working)
  const [busy, setBusy] = useState(false)
  const [room, setRoom] = useState<Size | null>(null)
  const frame = useSharedValue<Frame | null>(null)
  const shown = room && fitted(image, room)

  const during = async (work: () => Promise<void>) => {
    setBusy(true)
    await work().catch(onFail)
    setBusy(false)
  }

  const rotate = () =>
    during(async () => {
      const next = await turned(image)
      frame.value = null
      setImage(next)
    })

  const finish = () => during(async () => onDone({ ...(await cropped(image, cutOf(frame.value ?? shown!, shown!, image))), working: mine }))

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.night, paddingTop: top, paddingBottom: bottom }}>
      <View style={{ flex: 1, margin, marginHorizontal: clearOfBackSwipe, direction: "ltr" }} onLayout={({ nativeEvent: { layout } }) => setRoom({ width: layout.width, height: layout.height })}>
        {shown ? <Cutter key={image.uri} uri={image.uri} shown={shown} frame={frame} /> : null}
      </View>
      <View style={{ paddingHorizontal: 12, paddingBottom: 12, gap: 8 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 8 }}>
          <Chip label={words.problem} chosen={!mine} onPress={() => setMine(false)} />
          <Chip label={words.working} chosen={mine} onPress={() => setMine(true)} />
          <View style={{ flex: 1 }} />
          {busy ? <ActivityIndicator color={colors.second} style={{ width: 48 }} /> : <IconButton path={turn} name={words.turn} onPress={rotate} />}
        </View>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Button label={words.again} kind="second" disabled={busy} onPress={onAgain} style={{ minHeight: 60 }} />
          <Button label={label} disabled={busy || waits || !shown} onPress={finish} style={{ flex: 1, minHeight: 60 }} />
        </View>
      </View>
    </GestureHandlerRootView>
  )
}

function Cutter({ uri, shown, frame }: { uri: string; shown: Frame; frame: SharedValue<Frame | null> }) {
  const start = useSharedValue(shown)
  const grab = useSharedValue({ left: false, top: false, right: false, bottom: false })

  const drag = usePanGesture({
    minDistance: 0,
    onBegin: ({ x, y }) => {
      "worklet"
      start.value = frame.value ?? shown
      grab.value = grabbed(start.value, x, y)
    },
    onUpdate: ({ translationX, translationY }) => {
      "worklet"
      frame.value = dragged(start.value, grab.value, translationX, translationY, shown)
    },
  })

  const placed = useAnimatedStyle(() => {
    const { x, y, width, height } = frame.value ?? shown
    return { left: x, top: y, width, height }
  })
  const above = useAnimatedStyle(() => ({ left: shown.x, top: shown.y, width: shown.width, height: (frame.value ?? shown).y - shown.y }))
  const below = useAnimatedStyle(() => {
    const { y, height } = frame.value ?? shown
    return { left: shown.x, top: y + height, width: shown.width, height: shown.y + shown.height - y - height }
  })
  const before = useAnimatedStyle(() => {
    const { x, y, height } = frame.value ?? shown
    return { left: shown.x, top: y, width: x - shown.x, height }
  })
  const after = useAnimatedStyle(() => {
    const { x, y, width, height } = frame.value ?? shown
    return { left: x + width, top: y, width: shown.x + shown.width - x - width, height }
  })

  return (
    <GestureDetector gesture={drag}>
      <View collapsable={false} style={{ flex: 1 }}>
        <Picture source={{ uri }} style={{ position: "absolute", left: shown.x, top: shown.y, width: shown.width, height: shown.height }} />
        {[above, below, before, after].map((style, at) => (
          <Animated.View key={at} style={[{ position: "absolute", backgroundColor: "rgba(0,0,0,0.6)" }, style]} />
        ))}
        <Animated.View style={[{ position: "absolute", borderWidth: 1, borderColor: "#ffffff" }, placed]}>
          {corners.map((corner, at) => (
            <View key={at} style={[{ position: "absolute", width: 24, height: 24, borderColor: "#ffffff" }, corner]} />
          ))}
        </Animated.View>
      </View>
    </GestureDetector>
  )
}

const corners = [
  { left: -3, top: -3, borderLeftWidth: 4, borderTopWidth: 4 },
  { right: -3, top: -3, borderRightWidth: 4, borderTopWidth: 4 },
  { left: -3, bottom: -3, borderLeftWidth: 4, borderBottomWidth: 4 },
  { right: -3, bottom: -3, borderRightWidth: 4, borderBottomWidth: 4 },
]
