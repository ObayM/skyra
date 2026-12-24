import { useEffect, useMemo, useState } from "react"
import { AccessibilityInfo, BackHandler, Pressable, useWindowDimensions, View } from "react-native"
import { GestureDetector, GestureHandlerRootView } from "react-native-gesture-handler"
import Animated, { FadeIn, FadeOut, useReducedMotion } from "react-native-reanimated"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import type { Store } from "../data/store"
import { today } from "../session"
import { useLook } from "../theme"
import { buzz, Txt } from "../ui"
import { useWords } from "../words"
import { wholeSky, type Size } from "./camera"
import { chartOf, nearest, type Chart, type Spot } from "./chart"
import { Empty } from "./Empty"
import { groupsOf, litIn, starsIn, type Group } from "./groups"
import { labelsOf } from "./labels"
import { List } from "./List"
import { Names, Ring } from "./Names"
import { Sheet } from "./Sheet"
import { Stars } from "./Stars"
import { useCamera } from "./useCamera"
import { useSkyWords } from "./look"

type Props = { store: Store; onLesson: (id: string) => void; onReview: (ids: string[]) => void }
type Chosen = { lesson: string; star: string | null }

const finger = 32

function useScreenReader() {
  const [reading, setReading] = useState(false)
  useEffect(() => {
    AccessibilityInfo.isScreenReaderEnabled().then(setReading)
    const change = AccessibilityInfo.addEventListener("screenReaderChanged", setReading)
    return () => change.remove()
  }, [])
  return reading
}

function find(groups: Group[], chosen: Chosen | null) {
  const lesson = chosen && groups.flatMap(group => group.lessons).find(({ id }) => id === chosen.lesson)
  if (!lesson) return null
  const star = chosen.star ? starsIn(lesson).find(({ id }) => id === chosen.star) : null
  return star === undefined ? null : { lesson, star }
}

export function Sky({ store, onLesson, onReview }: Props) {
  const words = useSkyWords()
  const { freeStudy } = useWords()
  const { colors } = useLook()
  const { top } = useSafeAreaInsets()
  const reading = useScreenReader()
  const still = useReducedMotion()
  const motion = !still && store.setting("motion") !== "false"
  const [view, setView] = useState<Size | null>(null)
  const [chosen, setChosen] = useState<Chosen | null>(null)
  const [sheetHeight, setSheetHeight] = useState(0)

  const chats = store.allChats()
  const stars = store.stars()
  const subjects = store.subjects()
  const cards = store.cards()
  const day = today()
  const groups = useMemo(() => groupsOf({ chats, stars, subjects, cards }, day, freeStudy), [chats, stars, subjects, cards, day, freeStudy])
  const chart = useMemo(() => chartOf(groups, chats[0]?.id ?? ""), [groups])
  const lit = litIn(groups)
  const open = find(groups, chosen)

  useEffect(() => {
    if (!open) return
    const back = BackHandler.addEventListener("hardwareBackPress", () => {
      setChosen(null)
      return true
    })
    return () => back.remove()
  }, [!open])

  const pick = (spot: Spot | null) => {
    if (spot) buzz.tick()
    setChosen(spot && { lesson: spot.lesson, star: spot.star?.id ?? null })
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <View importantForAccessibility={open && reading ? "no-hide-descendants" : "auto"} style={{ paddingTop: top + 20, paddingHorizontal: 20, paddingBottom: 8 }}>
        <Txt size={28} weight="semibold">{words.title}</Txt>
        {chart.lessons.length ? <Txt size={15} color={colors.second}>{lit ? words.count("stars", lit) : words.empty}</Txt> : null}
      </View>
      <View style={{ flex: 1, overflow: "hidden" }} onLayout={({ nativeEvent: { layout } }) => setView({ width: layout.width, height: layout.height })}>
        {!view ? null : !chart.lessons.length ? (
          <Empty view={view} />
        ) : reading ? (
          <List groups={groups} hidden={!!open} onPick={({ lesson, star }) => setChosen({ lesson: lesson.id, star: star?.id ?? null })} />
        ) : (
          <Open chart={chart} view={view} motion={motion} chosen={open && chosen} covered={open ? sheetHeight : 0} onPick={pick} />
        )}
        {open ? (
          <Sheet
            {...open}
            motion={motion}
            reading={reading}
            onHeight={setSheetHeight}
            onLesson={() => onLesson(open.lesson.id)}
            onReview={onReview}
            onClose={() => setChosen(null)}
          />
        ) : null}
      </View>
    </GestureHandlerRootView>
  )
}

type OpenProps = { chart: Chart; view: Size; motion: boolean; chosen: Chosen | null; covered: number; onPick: (spot: Spot | null) => void }

function placeOf({ stars, specks }: Chart, chosen: Chosen | null) {
  if (!chosen) return null
  return (chosen.star ? stars.find(({ star }) => star.id === chosen.star) : specks.find(({ lesson }) => lesson === chosen.lesson)) ?? null
}

function Open({ chart, view, motion, chosen, covered, onPick }: OpenProps) {
  const words = useSkyWords()
  const { colors } = useLook()
  const { fontScale } = useWindowDimensions()
  const labels = useMemo(() => labelsOf(chart, Math.min(fontScale, 1.5)), [chart, fontScale])
  const camera = useCamera({ area: chart.bounds, canvas: chart, view, motion, onTap: (x, y, scale) => onPick(nearest(chart, x, y, finger / scale)) })
  const thickness = Math.min(1.25, Math.max(1, 0.55 / wholeSky(chart.bounds, view).scale))
  const place = placeOf(chart, chosen)

  useEffect(() => {
    if (place && covered) camera.show(place, covered)
    else if (!place) camera.uncover()
  }, [place?.x, place?.y, covered])

  return (
    <>
      <GestureDetector gesture={camera.gesture}>
        <View collapsable={false} style={{ flex: 1, direction: "ltr" }}>
          <Animated.View pointerEvents="none" style={[{ position: "absolute", left: 0, top: 0, width: chart.width, height: chart.height }, camera.style]}>
            <Stars chart={chart} thickness={thickness} motion={motion} />
            {place ? <Ring x={place.x} y={place.y} scale={camera.scale} /> : null}
            <Names labels={labels} scale={camera.scale} />
          </Animated.View>
        </View>
      </GestureDetector>
      {camera.near && !chosen ? (
        <Animated.View entering={FadeIn.duration(180)} exiting={FadeOut.duration(140)} style={{ position: "absolute", bottom: 16, alignSelf: "center" }}>
          <Pressable accessibilityRole="button" onPress={() => camera.whole()} style={({ pressed }) => ({ minHeight: 48, justifyContent: "center", paddingHorizontal: 18, borderRadius: 10, borderWidth: 1, borderColor: colors.line, backgroundColor: pressed ? colors.pressed : colors.raised })}>
            <Txt size={15} weight="medium">{words.wholeSky}</Txt>
          </Pressable>
        </Animated.View>
      ) : null}
    </>
  )
}
