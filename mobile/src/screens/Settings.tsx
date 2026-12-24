import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react"
import { Alert, Appearance, BackHandler, Modal, Pressable, ScrollView, Switch, View } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { useDayWords, useReminder } from "../day"
import type { Store } from "../data/store"
import type { State } from "../data/sync"
import { close, tick } from "../icons"
import { KeyPage, serviceName } from "../key/KeyPage"
import { useKeyWords } from "../key/words"
import type { KeyRing } from "../live/key"
import type { Library } from "../live/library"
import { keepTheme, themeChoice, type ThemeChoice } from "../place"
import { dailyLimit } from "../session"
import { useSubjectWords } from "../subject/words"
import { useLook } from "../theme"
import { Button, Icon, IconButton, Txt } from "../ui"
import { appVersion, useUpdateWords, type Updates } from "../update"
import { useWords } from "../words"

type Props = { store: Store; keys: KeyRing; library: Library; email: string; state: State; updates: Updates; onClose: () => void; onSignOut: () => void }

const languages = [["en", "English"], ["ar", "العربية"]] as const

export const showTheme = (choice: ThemeChoice) => Appearance.setColorScheme(choice === "system" ? "unspecified" : choice)

export function Settings({ store, keys, library, email, state, updates, onClose, onSignOut }: Props) {
  const words = useWords()
  const { colors, language } = useLook()
  const { top, bottom } = useSafeAreaInsets()
  const reminder = useReminder()
  const dayWords = useDayWords()
  const updateWords = useUpdateWords()
  const keyWords = useKeyWords()
  const key = useSyncExternalStore(keys.onChange, keys.current)
  const subjectWords = useSubjectWords()
  const mathly = useSyncExternalStore(library.onChange, library.entry)
  const [onKey, setOnKey] = useState(false)
  const { phase } = updates.update
  const [theme, setTheme] = useState(themeChoice)
  const setting = (key: string, fallback: string) => store.setting(key) || fallback

  useEffect(() => {
    if (onKey) return
    const back = BackHandler.addEventListener("hardwareBackPress", () => {
      onClose()
      return true
    })
    return () => back.remove()
  }, [onClose, onKey])

  const pickTheme = (choice: ThemeChoice) => {
    keepTheme(choice)
    setTheme(choice)
    showTheme(choice)
  }

  const confirm = () => Alert.alert(words.signOutTitle, words.signOutMore, [{ text: words.cancel }, { text: words.signOut, onPress: onSignOut }], { cancelable: true })

  if (onKey) return <KeyPage keys={keys} onClose={() => setOnKey(false)} />

  return (
    <View style={{ flex: 1, backgroundColor: colors.night, paddingTop: top }}>
      <View style={{ height: 56, flexDirection: "row", alignItems: "center", paddingHorizontal: 4 }}>
        <IconButton path={close} name={words.close} onPress={onClose} />
        <Txt size={17} weight="semibold" style={{ flex: 1, textAlign: "center", marginEnd: 48 }}>{words.settings}</Txt>
      </View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: bottom + 32, gap: 28 }}>
        <Group title={words.account}>
          <Row label={email} detail={syncLine(state, words)} />
        </Group>
        <Group title={words.reviews}>
          <Choice
            label={words.aDay}
            detail={words.aDayMore}
            value={String(dailyLimit(store))}
            options={[...["10", "20", "30", "50", "100"].map(count => [count, count] as const), ["9999", words.noLimit]]}
            onPick={value => store.set("dailyReviews", value)}
          />
          <Toggle label={dayWords.reminder} detail={dayWords.reminderMore} on={reminder.minutes !== null} onChange={on => (on ? reminder.pick() : reminder.turnOff())} />
          {reminder.minutes === null ? null : <Link label={dayWords.reminderTime} value={dayWords.time(reminder.minutes)} onPress={reminder.pick} />}
          {reminder.blocked ? <Link label={dayWords.reminderBlocked} action={dayWords.openSettings} onPress={reminder.openSettings} /> : null}
        </Group>
        <Group title={words.teaching}>
          <Toggle label={words.guessFirst} detail={words.guessFirstMore} on={setting("guessFirst", "true") === "true"} onChange={on => store.set("guessFirst", String(on))} />
          <Choice label={words.lessonLanguage} value={setting("language", "follow")} options={[["follow", words.followMe], ...languages]} onPick={value => store.set("language", value)} />
          <Choice label={words.pronouns} value={store.setting("pronouns")} options={Object.entries(words.pronoun)} onPick={value => store.set("pronouns", value)} />
        </Group>
        <Group title={keyWords.whenOff}>
          {key ? (
            <Link label={serviceName(key.preset) ?? keyWords.title} detail={keyWords.spent(keys.spent())} {...(key.model ? { value: key.name } : { action: keyWords.pick })} onPress={() => setOnKey(true)} />
          ) : (
            <Link label={keyWords.add} detail={keyWords.addMore} onPress={() => setOnKey(true)} />
          )}
        </Group>
        <Group title="Mathly">
          {mathly.phase === "in" ? (
            <Link label={subjectWords.signedIn} action={subjectWords.signOut} onPress={library.signOut} />
          ) : (
            <Link label={subjectWords.signIn} detail={mathly.phase === "waiting" ? subjectWords.waiting : mathly.problem ? subjectWords.problems[mathly.problem] : subjectWords.whenOff} onPress={library.signIn} />
          )}
        </Group>
        <Group title={words.appearance}>
          <Choice label={words.interface} value={language} options={languages} onPick={value => store.set("interfaceLanguage", value)} />
          <Choice label={words.theme} value={theme} options={Object.entries(words.themes)} onPick={value => pickTheme(value as ThemeChoice)} />
          <Toggle label={words.motion} on={setting("motion", "true") === "true"} onChange={on => store.set("motion", String(on))} />
        </Group>
        <Group title={updateWords.updates}>
          {phase === "ready" ? (
            <Link label={`Skyra ${appVersion()}`} detail={updateWords.line(updates.update)} action={updateWords.install} onPress={updates.install} />
          ) : phase === "current" || phase === "failed" ? (
            <Link label={`Skyra ${appVersion()}`} detail={updateWords.line(updates.update)} action={updateWords.check} onPress={updates.check} />
          ) : (
            <Row label={`Skyra ${appVersion()}`} detail={updateWords.line(updates.update)} />
          )}
        </Group>
        <Button label={words.signOut} kind="ghost" onPress={confirm} />
      </ScrollView>
    </View>
  )
}

function syncLine({ phase, syncedAt }: State, words: ReturnType<typeof useWords>) {
  if (phase === "syncing") return words.syncing
  const minutes = syncedAt ? Math.floor((Date.now() - syncedAt) / 60_000) : 0
  if (phase !== "idle" && !syncedAt) return words.waiting
  return minutes ? words.syncedAgo(minutes) : words.synced
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  const { colors } = useLook()
  return (
    <View style={{ gap: 8 }}>
      <Txt size={13} weight="medium" color={colors.second}>{title}</Txt>
      <View style={{ borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, overflow: "hidden" }}>{children}</View>
    </View>
  )
}

type RowProps = { label: string; detail?: string; children?: ReactNode }

function Row({ label, detail, children }: RowProps) {
  const { colors } = useLook()
  return (
    <View style={{ minHeight: 60, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 10 }}>
      <View style={{ flex: 1 }}>
        <Txt size={16}>{label}</Txt>
        {detail ? <Txt size={13} color={colors.second}>{detail}</Txt> : null}
      </View>
      {children}
    </View>
  )
}

function Toggle({ on, onChange, ...row }: RowProps & { on: boolean; onChange: (on: boolean) => void }) {
  const { colors } = useLook()
  return (
    <Pressable accessibilityRole="switch" accessibilityLabel={row.label} accessibilityState={{ checked: on }} onPress={() => onChange(!on)}>
      <Row {...row}>
        <Switch importantForAccessibility="no" value={on} onValueChange={onChange} trackColor={{ true: colors.blue, false: colors.raised }} thumbColor="#ffffff" />
      </Row>
    </Pressable>
  )
}

function Link({ value, action, onPress, ...row }: RowProps & { value?: string; action?: string; onPress: () => void }) {
  const { colors } = useLook()
  const shown = value ?? action ?? ""
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={shown ? `${row.label}, ${shown}` : row.label} onPress={onPress} style={({ pressed }) => ({ backgroundColor: pressed ? colors.raised : "transparent" })}>
      <Row {...row}>
        <Txt size={16} weight={action ? "medium" : "regular"} color={action ? colors.blueText : colors.second}>{shown}</Txt>
      </Row>
    </Pressable>
  )
}

type Option = readonly [value: string, label: string]

function Choice({ value, options, onPick, ...row }: RowProps & { value: string; options: readonly Option[]; onPick: (value: string) => void }) {
  const { colors } = useLook()
  const { bottom } = useSafeAreaInsets()
  const [open, setOpen] = useState(false)
  const shown = options.find(([known]) => known === value)?.[1] ?? value

  const pick = (next: string) => {
    setOpen(false)
    onPick(next)
  }

  return (
    <>
      <Link {...row} value={shown} onPress={() => setOpen(true)} />
      <Modal visible={open} transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={() => setOpen(false)}>
        <Pressable accessible={false} onPress={() => setOpen(false)} style={{ flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.5)" }}>
          <View style={{ paddingTop: 12, paddingBottom: bottom + 12, borderTopLeftRadius: 20, borderTopRightRadius: 20, backgroundColor: colors.surface }}>
            <Txt size={13} weight="medium" color={colors.second} style={{ paddingHorizontal: 20, paddingVertical: 8 }}>{row.label}</Txt>
            {options.map(([known, label]) => (
              <Pressable key={known} accessibilityRole="radio" accessibilityState={{ checked: known === value }} onPress={() => pick(known)} style={({ pressed }) => ({ minHeight: 56, flexDirection: "row", alignItems: "center", paddingHorizontal: 20, backgroundColor: pressed ? colors.raised : "transparent" })}>
                <Txt size={17} style={{ flex: 1 }}>{label}</Txt>
                {known === value ? <Icon path={tick} size={20} color={colors.blueText} /> : null}
              </Pressable>
            ))}
          </View>
        </Pressable>
      </Modal>
    </>
  )
}
