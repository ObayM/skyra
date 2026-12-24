import { CameraView, useCameraPermissions } from "expo-camera"
import { fetch } from "expo/fetch"
import { useEffect, useRef, useState } from "react"
import { ActivityIndicator, BackHandler, Image, Linking, Platform, StyleSheet, View } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { keepAccount, pairCrypto, server, type Account } from "../account"
import { pair, readLink, type Link, type Reason } from "../data/pair"
import { useLook } from "../theme"
import { Button, buzz, Txt } from "../ui"
import { useWords } from "../words"

const phoneName = [Platform.constants.Brand, Platform.constants.Model].filter(Boolean).join(" ") || "Android"

export function Pair({ signedOut, onPaired }: { signedOut: boolean; onPaired: (account: Account) => void }) {
  const words = useWords()
  const { colors, theme } = useLook()
  const insets = useSafeAreaInsets()
  const [permission, ask] = useCameraPermissions()
  const [phase, setPhase] = useState<"start" | "scanning" | "signingIn">("start")
  const [refused, setRefused] = useState<Reason | null>(null)
  const [opened, setOpened] = useState<Link | null>(null)
  const busy = useRef(false)

  useEffect(() => {
    const receive = (url: string | null) => {
      const link = url && readLink(url)
      if (link && !("refused" in link)) setOpened(link)
    }
    Linking.getInitialURL().then(receive)
    const listener = Linking.addEventListener("url", event => receive(event.url))
    return () => listener.remove()
  }, [])

  useEffect(() => {
    if (phase !== "scanning") return
    const back = BackHandler.addEventListener("hardwareBackPress", () => {
      setPhase("start")
      return true
    })
    return () => back.remove()
  }, [phase])

  const signIn = async (link: Link | { refused: Reason }) => {
    if (busy.current) return
    busy.current = true
    setPhase("signingIn")
    const answer = "refused" in link ? link : await pair({ link, name: phoneName, server, crypto: pairCrypto, fetch: fetch as typeof globalThis.fetch })
    busy.current = false
    setOpened(null)
    if ("refused" in answer) {
      setRefused(answer.refused)
      setPhase("start")
    } else {
      buzz.right()
      onPaired(keepAccount(answer))
    }
  }

  const scan = async () => {
    setRefused(null)
    const { granted } = permission?.granted ? permission : await ask()
    if (granted) setPhase("scanning")
  }

  if (phase === "scanning")
    return (
      <View style={{ flex: 1, backgroundColor: "#000000" }}>
        <CameraView style={StyleSheet.absoluteFill} barcodeScannerSettings={{ barcodeTypes: ["qr"] }} onBarcodeScanned={({ data }) => signIn(readLink(data))} />
        <View style={{ flex: 1, justifyContent: "flex-end", padding: 16, paddingBottom: insets.bottom + 16 }}>
          <View style={{ backgroundColor: colors.night, borderRadius: 16, padding: 16, gap: 16 }}>
            <Txt size={17}>{words.aim}</Txt>
            <Button label={words.cancel} kind="second" onPress={() => setPhase("start")} />
          </View>
        </View>
      </View>
    )

  const blocked = permission && !permission.granted && !permission.canAskAgain
  const problem = refused ? (words.refused[refused] ?? words.refused.server) : blocked ? words.cameraOff : signedOut ? words.signedOut : ""

  return (
    <View style={{ flex: 1, backgroundColor: colors.night }}>
      <Image source={theme === "light" ? require("../../assets/day.jpg") : require("../../assets/night.jpg")} style={{ flex: 1, width: "100%" }} resizeMode="cover" />
      <View style={{ padding: 24, paddingBottom: insets.bottom + 24, gap: 10 }}>
        <Txt size={28} weight="semibold">{words.pairTitle}</Txt>
        <Txt size={17} color={colors.second}>{words.pairHow}</Txt>
        {problem ? <Txt size={15} color={colors.red}>{problem}</Txt> : null}
        <View style={{ height: 6 }} />
        {phase === "signingIn" ? (
          <View style={{ height: 60, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 12 }}>
            <ActivityIndicator color={colors.second} />
            <Txt size={17} color={colors.second}>{words.signingIn}</Txt>
          </View>
        ) : opened ? (
          <Button label={words.connect(opened.name)} onPress={() => signIn(opened)} style={{ minHeight: 60 }} />
        ) : blocked ? (
          <Button label={words.openSettings} onPress={() => Linking.openSettings()} style={{ minHeight: 60 }} />
        ) : (
          <Button label={words.scan} onPress={scan} style={{ minHeight: 60 }} />
        )}
      </View>
    </View>
  )
}
