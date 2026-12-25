import { useEffect, useMemo, useReducer, useState, useSyncExternalStore } from "react"
import { View } from "react-native"
import type { Message } from "../data/records"
import type { Store } from "../data/store"
import type { Step, Tail } from "../growth"
import { agentName } from "../live/agents"
import type { LiveChat, View as Shown } from "../live/chat"
import { givenOf } from "../live/exercise"
import type { LinkState } from "../live/link"
import type { ErrorKind, Shot } from "../live/shape"
import type { Computer } from "../live/use"
import { keep, type Taken } from "../photo/image"
import { TakePhoto } from "../photo/TakePhoto"
import { openDrawn } from "../pictures"
import { keepStep, lastStep } from "../place"
import { Bar, Header } from "../screens/Reader"
import { useStage, type Press } from "../stage"
import { layOut } from "../steps.mjs"
import { Button, IconButton } from "../ui"
import { useSubjectWords } from "../subject/words"
import { useWords } from "../words"
import { Ask, AskButton, PhotoButton } from "./Ask"
import { stop } from "./icons"
import { useLessonWords } from "./words"

const opening: Step = { id: "opening", messages: [] }
let visits = 0

type Props = { store: Store; computer: Computer; chat: LiveChat; onOpen: (chat: LiveChat) => void; onClose: () => void }

export function Lesson({ store, computer: { live, link, library }, chat, onOpen, onClose }: Props) {
  const words = useWords()
  const say = useLessonWords()
  const { signIn: signInToMathly, problems } = useSubjectWords()
  const view = useSyncExternalStore(chat.onChange, chat.view)
  const computer = useSyncExternalStore(link.onState, () => link.state)
  const [found, find] = useReducer((count: number) => count + 1, 0)
  const [draw] = useState(() => openDrawn(store, live.picture, find))
  const [visit] = useState(() => `${chat.id} ${++visits}`)
  const [asking, setAsking] = useState(false)
  const [taking, setTaking] = useState(false)

  const { steps, live: newest } = useMemo(() => {
    const { steps, live } = layOut(view.messages, view.after)
    const drawn = steps.map((step: Step) => ({ ...step, messages: step.messages.map(draw), reply: step.reply && draw(step.reply) }))
    return { steps: drawn.length ? drawn : [opening], live: Math.max(0, live) }
  }, [view, found])

  const last = steps.length - 1
  const [place, setPlace] = useState(() => lastStep(chat.id, steps))
  const at = Math.min(place, last)
  const [press, setPress] = useState<Press>({ does: at === last ? "done" : "next", ready: true })
  const mathly = useSyncExternalStore(library.onChange, library.entry)
  const outOfMathly = view.keyed && view.messages.at(-1)?.kind === "mathly_out"
  const [signingIn, setSigningIn] = useState(false)
  const tail = useTail(view, computer, newest, outOfMathly && mathly.problem ? problems[mathly.problem] : undefined)

  useEffect(() => {
    if (!signingIn || mathly.phase !== "in") return
    setSigningIn(false)
    if (outOfMathly) chat.retry()
  }, [mathly.phase])

  const signIn = () => {
    setSigningIn(true)
    void library.signIn()
  }

  const goTo = (step: number, among: Step[] = steps) => {
    setPlace(step)
    if (among[step]) keepStep(chat.id, among[step].id)
  }

  const exerciseOf = (id: string) => (chat.view().messages.find(message => message.id === id)!.pose as { exercise: unknown }).exercise

  const post = useStage(news => {
    switch (news.type) {
      case "button":
        return setPress(news)
      case "step":
        return goTo(news.at)
      case "answered":
        return chat.answer(news.id, givenOf(exerciseOf(news.id), news.value))
      case "drafted":
        return chat.draftAnswer(news.id, givenOf(exerciseOf(news.id), news.value))
      case "hinted":
        return chat.hint(news.id)
      case "revealed":
        return chat.showAnswer(news.id)
      case "didnt_click":
        chat.didntClick(news.id, say.didntClick)
        return goToReply()
      case "moved":
        return chat.moveScene(news.id, news.values)
      case "dropped":
        return chat.dropCard(news.id, news.at)
      case "kept":
        return chat.keepCards(news.id)
    }
  })

  useEffect(() => post({ type: "lesson", id: visit, steps, at, notation: view.notation, title: view.title, tail, canAsk: !view.busy && !view.exam }))

  const ask = (text: string, photo?: Shot) => {
    setAsking(false)
    if (view.busy) return chat.steer(text)
    chat.send(text, at < last ? { step: steps[at]!.id, text: textOf(steps[at]!) } : undefined, photo)
    goToReply()
  }

  function goToReply() {
    const { messages, after } = chat.view()
    const { steps: next, live } = layOut(messages, after)
    goTo(live, next)
  }

  const takePhoto = () => {
    setAsking(false)
    setTaking(true)
  }

  const askWithPhoto = async (taken: Taken) => {
    const photo = await keep(store, taken)
    setTaking(false)
    ask(view.draft.trim(), photo)
    chat.keepDraft("")
  }

  const onExercise = steps.slice(0, at + 1).findLast(step => step.messages.at(-1)?.role === "exercise")
  const next = suggested(view.messages)
  const failed = view.messages.at(-1)?.role === "error"
  const waits = view.busy && (view.sent || computer.phase === "ready")
  const goesOn = !view.exam && live.canAnswer() && !!view.plan?.concepts.some(concept => !concept.dropped && !concept.earned)

  const button = (() => {
    const pressStage = () => post({ type: "press" })
    if (press.does === "check") return { label: words.check, disabled: !press.ready, onPress: pressStage }
    if (press.does === "retry") return { label: words.tryAgain, onPress: pressStage }
    if (press.does === "step") return { label: say.nextStep, onPress: pressStage }
    if (press.does === "read") return { label: say.myTurn, onPress: pressStage }
    if (press.does === "return") return { label: words.toLesson, onPress: pressStage }
    if (press.does === "exercise") return { label: say.toExercise, onPress: pressStage }
    if (at < last) return { label: words.next, onPress: pressStage }
    if (waits) return { label: words.next, disabled: true, onPress: pressStage }
    if (outOfMathly && mathly.phase !== "in") return { label: signInToMathly, onPress: signIn }
    if (failed) return { label: words.tryAgain, onPress: chat.retry }
    if (next && !view.busy) return { label: say.nextLesson, detail: next.title as string, onPress: () => openNext(next.id) }
    if (goesOn) return { label: words.keepGoing, onPress: () => ask(view.language === "ar" ? "تابع" : "Continue") }
    return { label: words.done, onPress: onClose }
  })()

  const openNext = (message: string) => {
    const started = live.startNext(chat.id, message)
    if (started) onOpen(started)
  }

  return (
    <View style={{ flex: 1 }} pointerEvents="box-none">
      <Header title={view.title || words.freeStudy} share={shareOf(view, at, last)} onClose={onClose}>
        {view.busy ? <IconButton path={stop} name={say.stop} onPress={chat.stop} /> : null}
      </Header>
      <View style={{ flex: 1 }} pointerEvents="none" />
      <Bar>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <AskButton onPress={() => setAsking(true)} />
          {press.does === "check" && !view.exam && !view.busy ? <PhotoButton onPress={takePhoto} /> : null}
          <Button {...button} style={{ flex: 1, minHeight: 60 }} />
        </View>
      </Bar>
      {asking ? <Ask draft={view.draft} hint={steps[at]!.messages.length ? say.askHint : say.tellHint} onDraft={chat.keepDraft} onSend={ask} onPhoto={view.busy || view.exam ? undefined : takePhoto} onClose={() => setAsking(false)} /> : null}
      {taking ? <TakePhoto working={!!onExercise} label={say.send} waits={view.busy} onDone={askWithPhoto} onClose={() => setTaking(false)} /> : null}
    </View>
  )
}

function useTail(view: Shown, { phase }: LinkState, at: number, trouble?: string): Tail | undefined {
  const say = useLessonWords()
  const last = view.messages.at(-1)
  if (last?.role === "error") return { at, says: trouble ?? say.error(last.kind as ErrorKind, agentName(view.agent.provider), last.resetsAt as string, view.keyed), busy: false, held: [] }
  if (!view.busy) return
  const held = [...view.steering, ...view.queued]
  const lost = !view.sent && phase !== "ready"
  const says = lost ? (phase === "connecting" ? say.connecting : say.away) : view.reading ? say.readingPage(view.reading) : view.waiting ? say.thinking : ""
  return says || held.length ? { at, says, busy: !lost || phase === "connecting", held } : undefined
}

function suggested(messages: Message[]) {
  const at = messages.findLastIndex(message => message.role === "next")
  return at < 0 || messages.slice(at).some(({ role }) => role === "learner" || role === "result") ? undefined : messages[at]
}

function shareOf({ plan }: Shown, at: number, last: number) {
  const concepts = plan?.concepts.filter(concept => !concept.dropped) ?? []
  const earned = concepts.filter(concept => concept.earned).length
  return at === last && earned < concepts.length ? earned / concepts.length : (at + 1) / (last + 1)
}

function textOf({ messages }: Step) {
  const said = messages.map(({ text, title, pose }) => text ?? title ?? (pose as { exercise: { prompt: string } } | undefined)?.exercise.prompt)
  return said.filter(Boolean).join("\n")
}
