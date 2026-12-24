import { CameraView, useCameraPermissions } from "expo-camera"
import { launchImageLibraryAsync } from "expo-image-picker"
import { useEffect, useRef, useState } from "react"
import { ActivityIndicator, BackHandler, Linking, Pressable, StatusBar, View } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { close } from "../icons"
import { Button, buzz, IconButton, Txt } from "../ui"
import { useWords } from "../words"
import { Crop } from "./Crop"
import { gallery } from "./icons"
import { opened, type Image, type Taken } from "./image"
import { usePhotoWords } from "./words"

type Props = { working: boolean; label: string; waits?: boolean; onDone: (taken: Taken) => void; onClose: () => void }

export function TakePhoto({ working, label, waits = false, onDone, onClose }: Props) {
  const [image, setImage] = useState<Image | null>(null)
  const [failed, setFailed] = useState(false)
  const again = () => setImage(null)
  const back = useRef(onClose)
  back.current = image ? again : onClose

  useEffect(() => {
    const listener = BackHandler.addEventListener("hardwareBackPress", () => (back.current(), true))
    return () => listener.remove()
  }, [])

  const fail = () => {
    setFailed(true)
    again()
  }

  const open = async (uri: string) => {
    setFailed(false)
    await opened(uri).then(setImage, fail)
  }

  return (
    <View style={{ position: "absolute", top: 0, bottom: 0, left: 0, right: 0 }}>
      {image ? <Crop image={image} working={working} label={label} waits={waits} onAgain={again} onDone={onDone} onFail={fail} /> : <Camera failed={failed} onPicture={open} onClose={onClose} />}
    </View>
  )
}

function Camera({ failed, onPicture, onClose }: { failed: boolean; onPicture: (uri: string) => Promise<void>; onClose: () => void }) {
  const words = useWords()
  const say = usePhotoWords()
  const { top, bottom } = useSafeAreaInsets()
  const [permission, ask] = useCameraPermissions()
  const [ready, setReady] = useState(false)
  const [busy, setBusy] = useState(false)
  const view = useRef<CameraView>(null)
  const blocked = permission && !permission.granted && !permission.canAskAgain

  useEffect(() => {
    if (permission && !permission.granted && permission.canAskAgain) ask()
  }, [permission?.status])

  const during = async (work: () => Promise<string | undefined>) => {
    setBusy(true)
    const uri = await work().catch(() => "")
    if (uri !== undefined) await onPicture(uri)
    setBusy(false)
  }

  const shoot = () => {
    buzz.grab()
    during(async () => (await view.current!.takePictureAsync({ quality: 0.9, shutterSound: false })).uri)
  }

  const choose = () => during(async () => (await launchImageLibraryAsync({ mediaTypes: "images" })).assets?.[0]?.uri)

  return (
    <View style={{ flex: 1, backgroundColor: "#000000", paddingTop: top, paddingBottom: bottom }}>
      <StatusBar barStyle="light-content" />
      <View style={{ padding: 4, alignItems: "flex-start" }}>
        <IconButton path={close} name={words.close} color="#ffffff" onPress={onClose} />
      </View>
      <View style={{ flex: 1, justifyContent: "center" }}>
        {permission?.granted ? <CameraView ref={view} ratio="4:3" onCameraReady={() => setReady(true)} style={{ width: "100%", aspectRatio: 3 / 4, maxHeight: "100%", alignSelf: "center" }} /> : null}
        {blocked ? (
          <View style={{ padding: 24, gap: 16 }}>
            <Txt size={17} color="#ffffff">{words.cameraOff}</Txt>
            <Button label={words.openSettings} kind="second" onPress={() => Linking.openSettings()} />
          </View>
        ) : null}
      </View>
      {failed ? <Txt size={15} color="#ffffff" style={{ textAlign: "center", paddingHorizontal: 24, paddingTop: 12 }}>{say.failed}</Txt> : null}
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 32, paddingVertical: 20 }}>
        <IconButton path={gallery} name={say.choose} color="#ffffff" disabled={busy} onPress={choose} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={say.take}
          disabled={!ready || busy}
          onPress={shoot}
          style={({ pressed }) => ({ width: 76, height: 76, borderRadius: 38, borderWidth: 4, borderColor: "#ffffff", padding: 4, opacity: ready ? 1 : 0.35, transform: [{ scale: pressed ? 0.94 : 1 }] })}
        >
          <View style={{ flex: 1, borderRadius: 30, backgroundColor: "#ffffff", alignItems: "center", justifyContent: "center" }}>{busy ? <ActivityIndicator color="#000000" /> : null}</View>
        </Pressable>
        <View style={{ width: 48 }} />
      </View>
    </View>
  )
}
