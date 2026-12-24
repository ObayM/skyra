import { useEffect, useRef } from "react"
import { AccessibilityInfo, View, type HostInstance } from "react-native"
import Animated, { FadeIn, FadeInDown, FadeOut, FadeOutDown } from "react-native-reanimated"
import { close } from "../icons"
import { useLook } from "../theme"
import { Button, IconButton, Txt } from "../ui"
import { useWords } from "../words"
import type { SkyLesson, SkyStar } from "./groups"
import { useInk, useSkyWords } from "./look"
import { Sparkle } from "./Stars"
import { statusOf } from "./words"

type Props = { lesson: SkyLesson; star: SkyStar | null; motion: boolean; reading: boolean; onHeight: (height: number) => void; onLesson: () => void; onReview: (ids: string[]) => void; onClose: () => void }

export function Sheet({ lesson, star, motion, reading, onHeight, onLesson, onReview, onClose }: Props) {
  const words = useSkyWords()
  const shared = useWords()
  const ink = useInk()
  const { colors } = useLook()
  const heading = useRef<HostInstance>(null)
  const name = star?.skill ?? lesson.title
  const place = star ? lesson.title : lesson.subject
  const status = star ? statusOf(star, words) : words.noStars
  const due = star?.due ?? []

  useEffect(() => {
    if (reading && heading.current) AccessibilityInfo.sendAccessibilityEvent(heading.current, "focus")
  }, [reading, name])

  return (
    <Animated.View
      entering={motion ? FadeInDown.duration(220) : FadeIn.duration(180)}
      exiting={motion ? FadeOutDown.duration(140) : FadeOut.duration(140)}
      onLayout={event => onHeight(event.nativeEvent.layout.height)}
      style={{ position: "absolute", left: 0, right: 0, bottom: 0, paddingTop: 12, paddingBottom: 16, gap: 16, borderTopLeftRadius: 16, borderTopRightRadius: 16, borderWidth: 1, borderBottomWidth: 0, borderColor: colors.line, backgroundColor: colors.surface }}
    >
      <View style={{ flexDirection: "row", paddingStart: 20, paddingEnd: 8 }}>
        <View ref={heading} accessible accessibilityLabel={[name, place, status].join(", ")} style={{ flex: 1, paddingTop: 8, gap: 4 }}>
          <View style={{ flexDirection: "row", gap: 10 }}>
            {star ? (
              <View style={{ width: 16, height: 28 }}>
                <Sparkle x={8} y={14} size={16} color={star.planned ? ink.star : colors.gold} opacity={star.planned ? 0.35 : 1} />
              </View>
            ) : null}
            <Txt size={20} weight="semibold" lines={3} style={{ flex: 1 }}>{name}</Txt>
          </View>
          <Txt size={15} color={colors.second} lines={2}>{place}</Txt>
          <Txt size={15} color={colors.second}>{status}</Txt>
        </View>
        <IconButton path={close} name={shared.close} onPress={onClose} />
      </View>
      <View style={{ flexDirection: "row", gap: 8, paddingHorizontal: 16 }}>
        <Button label={words.openLesson} kind={due.length ? "second" : "primary"} onPress={onLesson} style={{ flex: 1 }} />
        {due.length ? <Button label={words.count("review", due.length)} onPress={() => onReview(due)} style={{ flex: 1 }} /> : null}
      </View>
    </Animated.View>
  )
}
