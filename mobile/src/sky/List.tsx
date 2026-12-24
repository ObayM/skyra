import { useMemo } from "react"
import { Pressable, SectionList, View } from "react-native"
import { useLook } from "../theme"
import { Txt } from "../ui"
import { starsIn, type Group, type SkyLesson, type SkyStar } from "./groups"
import { useSkyWords } from "./look"
import { statusOf } from "./words"

export type Pick = { lesson: SkyLesson; star: SkyStar | null }

export function List({ groups, hidden, onPick }: { groups: Group[]; hidden: boolean; onPick: (pick: Pick) => void }) {
  const words = useSkyWords()
  const { colors } = useLook()
  const sections = useMemo(() => groups.flatMap(group => group.lessons).map(lesson => {
    const stars = starsIn(lesson)
    return { key: lesson.id, lesson, data: (stars.length ? stars : [null]).map((star): Pick => ({ lesson, star })) }
  }), [groups])

  return (
    <SectionList
      sections={sections}
      keyExtractor={({ lesson, star }, i) => `${star?.id ?? lesson.id}${i}`}
      importantForAccessibility={hidden ? "no-hide-descendants" : "auto"}
      stickySectionHeadersEnabled={false}
      contentContainerStyle={{ paddingBottom: 24 }}
      renderSectionHeader={({ section }) => (
        <View accessible accessibilityRole="header" style={{ paddingHorizontal: 20, paddingTop: 24, paddingBottom: 4 }}>
          <Txt size={17} weight="medium">{section.lesson.title}</Txt>
          <Txt size={13} color={colors.second}>{section.lesson.subject}</Txt>
        </View>
      )}
      renderItem={({ item }) => (
        <Pressable accessibilityRole="button" onPress={() => onPick(item)} style={({ pressed }) => ({ minHeight: 56, justifyContent: "center", paddingHorizontal: 20, paddingVertical: 8, backgroundColor: pressed ? colors.raised : "transparent" })}>
          <Txt size={16}>{item.star?.skill ?? words.noStars}</Txt>
          {item.star ? <Txt size={13} color={colors.second}>{statusOf(item.star, words)}</Txt> : null}
        </Pressable>
      )}
    />
  )
}
