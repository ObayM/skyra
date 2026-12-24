import type { ReactNode } from "react"
import { View } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { close } from "../icons"
import { useWords } from "../words"
import { IconButton, Progress, Txt } from "../ui"
import { useLook } from "../theme"

export const barHeight = 84

export function Header({ title, share, onClose, children }: { title: string; share: number; onClose: () => void; children?: ReactNode }) {
  const { colors } = useLook()
  const words = useWords()
  const { top } = useSafeAreaInsets()
  return (
    <View style={{ paddingTop: top, backgroundColor: colors.night }}>
      <View style={{ height: headerHeight - 2, flexDirection: "row", alignItems: "center", paddingHorizontal: 4 }}>
        <IconButton path={close} name={words.close} onPress={onClose} />
        <Txt size={15} color={colors.second} lines={1} style={{ flex: 1, textAlign: "center" }}>{title}</Txt>
        {children ?? <View style={{ width: 48 }} />}
      </View>
      <Progress share={share} />
    </View>
  )
}

export const headerHeight = 58

export function Bar({ children }: { children: ReactNode }) {
  const { colors } = useLook()
  const { bottom } = useSafeAreaInsets()
  return (
    <View style={{ height: barHeight + bottom, paddingBottom: bottom, backgroundColor: colors.night, borderTopWidth: 1, borderColor: colors.line, justifyContent: "center", paddingHorizontal: 12 }}>
      {children}
    </View>
  )
}
