import { createContext, forwardRef, useContext, useEffect, useImperativeHandle, useRef, type RefObject } from "react"
import { useWindowDimensions, type StyleProp, type ViewStyle } from "react-native"
import { WebView } from "react-native-webview"
import { growth, type LessonOrder } from "./growth"
import { useLook } from "./theme"
import { buzz } from "./ui"

export type Face = {
  id: string
  front: string
  back: string
  frontScene?: unknown
  backScene?: unknown
  frontPicture?: string
  backPicture?: string
  notation: "ar" | "latin"
  source: string
}
export type Press = { does: "check" | "retry" | "step" | "read" | "next" | "done" | "return" | "exercise"; ready: boolean }

type Order =
  | { type: "review"; cards: Face[]; at: number; flipped?: boolean; still?: boolean }
  | { type: "go"; cards: Face[]; at: number; flipped?: boolean }
  | { type: "flip" }
  | { type: "grade"; grade: number }
  | LessonOrder
  | { type: "press" }

export type News =
  | { type: "ready" }
  | { type: "flipped"; id: string }
  | { type: "graded"; id: string; grade: 1 | 2 | 3 | 4 }
  | { type: "step"; at: number }
  | ({ type: "button" } & Press)
  | { type: "answered" | "drafted"; id: string; value: unknown }
  | { type: "hinted" | "revealed" | "didnt_click" | "kept"; id: string }
  | { type: "dropped"; id: string; at: number }
  | { type: "moved"; id: string; values: Record<string, unknown> }
  | { type: "moment"; kind: keyof typeof buzz }
  | { type: "fault"; text: string }

export type StageHandle = { post(order: Order): void; listen(hear: (news: News) => void): () => void }

export const StageContext = createContext<RefObject<StageHandle | null>>({ current: null })

export function useStage(hear: (news: News) => void) {
  const stage = useContext(StageContext)
  const latest = useRef(hear)
  latest.current = hear
  useEffect(() => stage.current?.listen(news => latest.current(news)), [stage])
  return (order: Order) => stage.current?.post(order)
}

const localServer = process.env.EXPO_PUBLIC_SKYRA_SERVER?.startsWith("http://") ?? false
const page = "file:///android_asset/stage/index.html"

export const Stage = forwardRef<StageHandle, { motion: boolean; style?: StyleProp<ViewStyle> }>(function Stage({ motion, style }, ref) {
  const { theme, language, colors } = useLook()
  const { fontScale } = useWindowDimensions()
  const web = useRef<WebView<{}>>(null)
  const ready = useRef(false)
  const hear = useRef<((news: News) => void) | null>(null)
  const shown = useRef<Order | null>(null)
  const look = { type: "look", theme, language, motion, scale: fontScale }

  const send = (order: object) => web.current?.injectJavaScript(`window.stage.post(${JSON.stringify(JSON.stringify(order))});true`)

  const remember = (order: Order) => {
    if (order.type === "review" || order.type === "lesson") shown.current = order
    else if (order.type === "go") shown.current = { type: "review", cards: order.cards, at: order.at }
  }

  useImperativeHandle(ref, () => ({
    post(order) {
      const before = shown.current
      remember(order)
      if (!ready.current) return
      const next = order.type === "lesson" && before?.type === "lesson" && before.id === order.id ? growth(before, order) : order
      if (next) send(next)
    },
    listen(next) {
      hear.current = next
      return () => {
        if (hear.current === next) hear.current = null
      }
    },
  }))

  useEffect(() => {
    if (ready.current) send(look)
  }, [theme, language, motion, fontScale])

  const receive = (news: News) => {
    if (news.type === "ready") {
      ready.current = true
      send(look)
      if (shown.current) send(shown.current)
    } else if (news.type === "moment") {
      buzz[news.kind]?.()
    } else {
      if (news.type === "step" && shown.current?.type === "lesson") shown.current = { ...shown.current, at: news.at }
      if (news.type === "fault") console.warn(news.text)
      hear.current?.(news)
    }
  }

  return (
    <WebView<{}>
      ref={web}
      source={{ uri: page }}
      originWhitelist={["file://*"]}
      onShouldStartLoadWithRequest={request => request.url.startsWith(page)}
      onMessage={event => receive(JSON.parse(event.nativeEvent.data))}
      onRenderProcessGone={() => {
        ready.current = false
        web.current?.reload()
      }}
      allowFileAccess
      allowFileAccessFromFileURLs
      setSupportMultipleWindows={false}
      setBuiltInZoomControls={false}
      overScrollMode="never"
      textZoom={100}
      showsVerticalScrollIndicator={false}
      showsHorizontalScrollIndicator={false}
      webviewDebuggingEnabled={__DEV__ || localServer}
      style={{ backgroundColor: colors.night }}
      containerStyle={style}
    />
  )
})
