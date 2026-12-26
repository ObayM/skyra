import * as SplashScreen from "expo-splash-screen"
import * as SystemUI from "expo-system-ui"
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react"
import { ActivityIndicator, AppState, BackHandler, Pressable, StatusBar, useColorScheme, View } from "react-native"
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from "react-native-reanimated"
import { SafeAreaProvider, useSafeAreaInsets } from "react-native-safe-area-context"
import { scheduleOnRN } from "react-native-worklets"
import { clearBooks } from "./cellar"
import { fetch, files, forgetAccount, savedAccount, server, type Account } from "./account"
import { CardPage, type Opened } from "./cards/CardPage"
import { Cards } from "./cards/Cards"
import { forgetDays, useDays, useReviewLink } from "./day"
import { openDatabase } from "./data/expo"
import { openStore, type Store, type Topic } from "./data/store"
import { openSync, type State, type Sync } from "./data/sync"
import { book, cards, sky, sun } from "./icons"
import { Lesson } from "./lesson/Lesson"
import { New } from "./lesson/New"
import type { LiveChat } from "./live/chat"
import type { Course } from "./live/library"
import { useComputer } from "./live/use"
import { Lessons } from "./screens/Lessons"
import { Pair } from "./screens/Pair"
import { barHeight, headerHeight, useBottom } from "./screens/Reader"
import { themeChoice } from "./place"
import { Review } from "./screens/Review"
import { Settings, showTheme } from "./screens/Settings"
import { Today } from "./screens/Today"
import { queue } from "./session"
import { Sky } from "./sky/Sky"
import { Courses } from "./subject/Courses"
import { SubjectPage } from "./subject/SubjectPage"
import { Stage, StageContext, type StageHandle } from "./stage"
import { LookContext, lookOf, useLook } from "./theme"
import { Button, Centred, Icon, Txt } from "./ui"
import { useUpdates } from "./update"
import { useWords } from "./words"

SplashScreen.preventAutoHideAsync()
showTheme(themeChoice())

const store = openStore(openDatabase("skyra.db"))
const phoneLanguage = () => (Intl.DateTimeFormat().resolvedOptions().locale.startsWith("ar") ? "ar" : "en")
const topics: Topic[] = ["card", "chat", "subject", "star", "setting", "picture"]

export function App() {
  const [, redraw] = useReducer((count: number) => count + 1, 0)
  const [account, setAccount] = useState(savedAccount)
  const [signedOut, setSignedOut] = useState(false)
  const theme = useColorScheme() === "light" ? "light" : "dark"
  const language = (store.setting("interfaceLanguage") || phoneLanguage()) === "ar" ? "ar" : "en"
  const look = useMemo(() => lookOf(theme, language), [theme, language])

  useEffect(() => {
    const leave = topics.map(topic => store.watch(topic, redraw))
    return () => leave.forEach(stop => stop())
  }, [])

  useEffect(() => void SystemUI.setBackgroundColorAsync(look.colors.night), [look])

  const leave = useCallback((forced: boolean) => {
    if (!forced && account) fetch(`${server}/v1/signout`, { method: "POST", headers: { authorization: `Bearer ${account.token}` }, body: "{}" }).catch(() => {})
    forgetDays()
    forgetAccount()
    clearBooks()
    setSignedOut(forced)
    setAccount(null)
  }, [account])

  return (
    <SafeAreaProvider>
      <LookContext value={look}>
        <StatusBar barStyle={theme === "light" ? "dark-content" : "light-content"} />
        <View style={{ flex: 1, backgroundColor: look.colors.night, direction: language === "ar" ? "rtl" : "ltr" }} onLayout={() => SplashScreen.hide()}>
          {account ? <Home account={account} onLeave={leave} /> : <Pair signedOut={signedOut} onPaired={setAccount} />}
        </View>
      </LookContext>
    </SafeAreaProvider>
  )
}

function useSync(account: Account, onSignedOut: () => void) {
  const [state, setState] = useState<State>({ phase: "syncing", syncedAt: null })
  const sync = useRef<Sync | null>(null)

  useEffect(() => {
    const opened = openSync({ store, server, token: account.token, email: account.email, files, fetch })
    sync.current = opened
    opened.onState(next => {
      setState(next)
      if (next.phase === "signedOut") onSignedOut()
    })
    opened.now()
    const active = AppState.addEventListener("change", phase => phase !== "inactive" && opened.now())
    return () => {
      active.remove()
      opened.close()
    }
  }, [account.token])

  return { state, now: () => sync.current?.now() }
}

type Reading = { kind: "review"; ids?: string[] } | { kind: "lesson"; chat: LiveChat } | { kind: "card"; opened: Opened }
type Starting = { photo?: boolean; subject?: string }
type Place = { subject: string; course?: undefined } | { course: Course; subject?: undefined }
type Tab = "today" | "lessons" | "cards" | "sky"

function Home({ account, onLeave }: { account: Account; onLeave: (forced: boolean) => void }) {
  const { state, now } = useSync(account, () => onLeave(true))
  const { colors, language } = useLook()
  const spoken = useRef(language)
  spoken.current = language
  const computer = useComputer(store, account, () => spoken.current)
  const { top } = useSafeAreaInsets()
  const bottom = useBottom()
  const still = useReducedMotion()
  const motion = !still && store.setting("motion") !== "false"
  const stage = useRef<StageHandle>(null)
  const [tab, setTab] = useState<Tab>("today")
  const [settings, setSettings] = useState(false)
  const [starting, setStarting] = useState<Starting | null>(null)
  const [place, setPlace] = useState<Place | null>(null)
  const [browsing, setBrowsing] = useState(false)
  const [reading, setReading] = useState<Reading | null>(null)
  const cover = useSharedValue(1)
  const covering = useAnimatedStyle(() => ({ opacity: cover.value }))

  const open = (next: Reading) => {
    setReading(next)
    cover.value = withTiming(0, { duration: motion ? 180 : 0 })
  }

  const read = (chat: LiveChat) => {
    setStarting(null)
    open({ kind: "lesson", chat })
  }

  const readLesson = (id: string) => read(computer.live.open(id))

  const close = () => {
    computer.live.leave()
    cover.value = withTiming(1, { duration: motion ? 140 : 0 }, () => scheduleOnRN(setReading, null))
  }

  useDays(store)
  const updates = useUpdates(account.token)
  useReviewLink(() => {
    setSettings(false)
    setStarting(null)
    setPlace(null)
    setBrowsing(false)
    if (!queue(store).length) setTab("today")
    else if (reading?.kind !== "review") open({ kind: "review" })
  })

  const covered = settings || browsing || !!place || !!starting

  const goBack = useRef<() => boolean>(() => false)
  goBack.current = () => {
    if (reading) close()
    else if (tab !== "today") setTab("today")
    else return false
    return true
  }

  useEffect(() => {
    const back = BackHandler.addEventListener("hardwareBackPress", () => goBack.current())
    return () => back.remove()
  }, [])

  if (!store.remote.filled()) return <Filling state={state} onRetry={now} />

  return (
    <StageContext value={stage}>
      <View importantForAccessibility={reading ? "auto" : "no-hide-descendants"} style={{ position: "absolute", left: 0, right: 0, top: top + headerHeight, bottom: bottom + barHeight }}>
        <Stage ref={stage} motion={motion} style={{ flex: 1 }} />
      </View>
      {reading?.kind === "review" ? <Review store={store} ids={reading.ids} onClose={close} /> : null}
      {reading?.kind === "card" ? <CardPage store={store} opened={reading.opened} onClose={close} /> : null}
      {reading?.kind === "lesson" ? <Lesson key={reading.chat.id} store={store} computer={computer} chat={reading.chat} onOpen={read} onClose={close} /> : null}
      <Animated.View pointerEvents={reading ? "none" : "auto"} style={[{ position: "absolute", top: 0, bottom: 0, left: 0, right: 0, backgroundColor: colors.night }, covering]}>
        <View importantForAccessibility={covered ? "no-hide-descendants" : "auto"} style={{ flex: 1 }}>
          <View style={{ flex: 1 }}>
            {tab === "today" ? (
              <Today store={store} updates={updates} onReview={() => open({ kind: "review" })} onLesson={readLesson} onPhoto={() => setStarting({ photo: true })} onSettings={() => setSettings(true)} />
            ) : tab === "lessons" ? (
              <Lessons store={store} onLesson={readLesson} onSubject={subject => setPlace({ subject })} onCourses={() => setBrowsing(true)} onNew={() => setStarting({})} />
            ) : tab === "sky" ? (
              <Sky store={store} onLesson={readLesson} onReview={ids => open({ kind: "review", ids })} />
            ) : (
              <Cards store={store} active={!reading} onReview={ids => open({ kind: "review", ids })} onOpen={opened => open({ kind: "card", opened })} />
            )}
          </View>
          <Tabs tab={tab} onPick={setTab} />
        </View>
        {settings ? (
          <View style={{ position: "absolute", top: 0, bottom: 0, left: 0, right: 0 }}>
            <Settings store={store} keys={computer.keys} email={account.email} state={state} updates={updates} onClose={() => setSettings(false)} onSignOut={() => onLeave(false)} />
          </View>
        ) : null}
        {browsing ? (
          <View importantForAccessibility={place || starting ? "no-hide-descendants" : "auto"} style={{ position: "absolute", top: 0, bottom: 0, left: 0, right: 0 }}>
            <Courses store={store} library={computer.library} covered={!!place || !!reading || !!starting} onOpen={course => setPlace({ course })} onClose={() => setBrowsing(false)} />
          </View>
        ) : null}
        {place ? (
          <View importantForAccessibility={starting ? "no-hide-descendants" : "auto"} style={{ position: "absolute", top: 0, bottom: 0, left: 0, right: 0 }}>
            <SubjectPage key={place.subject ?? place.course.id} store={store} computer={computer} id={place.subject} offered={place.course} covered={!!reading || !!starting} onLesson={readLesson} onOpen={read} onNew={subject => setStarting({ subject })} onClose={() => setPlace(null)} />
          </View>
        ) : null}
        {starting ? (
          <View style={{ position: "absolute", top: 0, bottom: 0, left: 0, right: 0 }}>
            <New store={store} computer={computer} withPhoto={!!starting.photo} at={starting.subject} onOpen={read} onClose={() => setStarting(null)} />
          </View>
        ) : null}
      </Animated.View>
    </StageContext>
  )
}

function Tabs({ tab, onPick }: { tab: Tab; onPick: (tab: Tab) => void }) {
  const words = useWords()
  const { colors } = useLook()
  const { bottom } = useSafeAreaInsets()
  const all = [["today", sun], ["lessons", book], ["cards", cards], ["sky", sky]] as const
  return (
    <View style={{ flexDirection: "row", paddingBottom: bottom, borderTopWidth: 1, borderColor: colors.line, backgroundColor: colors.bar }}>
      {all.map(([name, path]) => (
        <Pressable key={name} accessibilityRole="tab" accessibilityState={{ selected: tab === name }} onPress={() => onPick(name)} style={{ flex: 1, height: 60, alignItems: "center", justifyContent: "center", gap: 2 }}>
          <Icon path={path} size={22} color={tab === name ? colors.text : colors.faint} />
          <Txt size={12} weight="medium" color={tab === name ? colors.text : colors.faint}>{words[name]}</Txt>
        </Pressable>
      ))}
    </View>
  )
}

function Filling({ state, onRetry }: { state: State; onRetry: () => void }) {
  const words = useWords()
  const { colors } = useLook()
  const stuck = state.phase === "offline" || state.phase === "failed"
  return (
    <Centred>
      <Txt size={26} weight="semibold">{words.gettingSky}</Txt>
      <Txt size={17} color={colors.second}>{stuck ? words.offline : words.gettingSkyMore}</Txt>
      {stuck ? <Button label={words.tryAgain} onPress={onRetry} /> : <ActivityIndicator color={colors.second} style={{ alignSelf: "flex-start", marginTop: 8 }} />}
    </Centred>
  )
}
