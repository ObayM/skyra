import type { AgentEvent, AgentId, Bound, Choice, HostMessage } from "../../../helper/src/wire.ts"
import { courseOpening } from "../../../app/lesson.mjs"
import { recallNote } from "../../../app/recall.mjs"
import type { Subject } from "../data/records"
import type { Store } from "../data/store"
import { realClock } from "../data/sync"
import type { Clock } from "../data/sync"
import { choiceFor, modelName, startingChoice } from "./agents"
import { openChat } from "./chat"
import type { LiveChat } from "./chat"
import type { Link } from "./link"
import { openPictures } from "./pictures"
import type { Finished } from "../subject/progress"
import type { Header, Mathly, Spare } from "./shape"
import { conceptsOf } from "./stars"
import { excerptOf } from "./told"

type Part = { id: string; title: string; file?: string; from?: number; to?: number }
type Course = Subject & { lessons?: Part[]; mathly?: Mathly; finished?: Finished }
type Start = { subject?: string; choice?: Choice }
type Options = { store: Store; link: Link; language: () => string; readFile: (url: string) => string; spare?: (tell: (chat: string, event: AgentEvent) => void) => Spare; clock?: Clock }
export type Live = ReturnType<typeof openLive>

function lessonOpening({ title, file, from, to }: Part, before?: Part, after?: Part) {
  const around = (before ? ` The lesson before it is "${before.title}".` : "") + (after ? ` The lesson after it is "${after.title}".` : "")
  return `<lesson_start>The learner pressed Start on "${title}". It is in ${file}, pages ${from} to ${to}.${around}</lesson_start>`
}

function nextOpening({ title, plan, page, topic }: Header, next: string) {
  const place = page ? `page ${page}${topic ? `, ${topic}` : ""}` : topic
  return `<next_lesson>The learner pressed Start on the next lesson you suggested, "${next}". The last lesson, "${title}", covered ${conceptsOf(plan).join(", ")}.${place ? ` It stopped at ${place}.` : ""}</next_lesson>`
}

const noSpare: Spare = { ready: () => false, name: () => "", knows: () => false, post: () => false }

export function openLive({ store, link, language, readFile, spare: openSpare = () => noSpare, clock = realClock }: Options) {
  const chats = new Map<string, LiveChat>()
  const naming = new Set<string>()
  const pictures = openPictures(link, store.newId)
  const statuses = new Map<AgentId, string>()
  const spare = openSpare((chat, event) => chats.get(chat)?.hearKey(event))
  let looking: LiveChat | null = null

  const leave = [
    link.onHeard(hear),
    link.onState(({ phase }) => {
      for (const chat of [...chats.values()]) phase === "ready" ? chat.connected() : chat.left()
      if (link.state.agents) agentsChanged()
    }),
    store.watch("chat", ids => ids.forEach(id => chats.get(id)?.arrived())),
  ]
  for (const id of store.unfinished()) chat(id).redeliver()

  function readPhoto(name: string) {
    const url = store.pictureUrl(name)
    return url ? readFile(url) : null
  }

  function chat(id: string, fresh?: Partial<Header> & Choice) {
    if (!chats.has(id)) chats.set(id, openChat({ id, store, talk: link.talk, spare, nameOf: choice => modelName(link.state.agents, choice), clock, language, readPhoto, fresh, onDone: () => name(id), onTitle: title => named(id, title) }))
    return chats.get(id)!
  }

  function hear(message: HostMessage) {
    if (message.type === "took") for (const known of [...chats.values()]) known.took(message.id)
    if (message.type === "picture") pictures.hear(message)
    if (message.type === "lost") chats.get(message.chat)?.lost()
    if (message.type === "problem") chats.get(message.chat)?.problem(message.kind)
    if (message.type === "event" && (chats.has(message.chat) || store.header(message.chat))) chat(message.chat).hear(message.seq, message.event)
  }

  function agentsChanged() {
    for (const [provider, { status }] of Object.entries(link.state.agents!) as [AgentId, { status: string }][]) {
      const before = statuses.get(provider)
      statuses.set(provider, status)
      if (status === "ready" && before !== "ready") for (const known of [...chats.values()]) known.agentReady(provider)
    }
    if (looking) settleAgent(looking)
  }

  function settleAgent(known: LiveChat) {
    const { agents } = link.state
    const { agent, messages, busy } = known.view()
    if (!agents || busy) return
    const choice = startingChoice(agents)
    if (!messages.length && !known.picked()) return known.choose(startingChoice(agents, agent), false, "")
    if (agents[agent.provider].status === "missing" && agents[choice.provider].status === "ready") known.choose(choice, false, modelName(agents, choice))
  }

  function name(id: string) {
    const { named, provider, model } = chat(id).header()
    const text = excerptOf(chat(id).view().messages)
    if (naming.has(id) || named || !text) return
    if (link.post({ type: "title", chat: id, text, ...choiceFor(link.state.agents, { provider, model, effort: "none" }) })) naming.add(id)
  }

  function named(id: string, title: string) {
    naming.delete(id)
    if (!chat(id).header().named) chat(id).rename(title)
  }

  function look(next: LiveChat) {
    if (looking !== next) looking?.look(false)
    looking = next
    next.look(true)
    settleAgent(next)
    return next
  }

  const subjectOf = (id?: string) => store.subjects().find(subject => subject.id === id) as Course | undefined
  const lessonChat = (subject: string | undefined, lesson: string) => store.allChats().find(known => known.subject === subject && known.lesson === lesson && (known.plan || !known.archived))

  function lastLanguage(subject: string) {
    const follows = (store.setting("language") || "follow") === "follow"
    return follows ? (store.allChats().find(known => known.subject === subject && known.language)?.language as string | undefined) : undefined
  }

  const copied = ({ provider, model, effort, language }: Header & Choice) => ({ provider, model, effort, language })

  function fresh(header: Partial<Header>, choice?: Choice) {
    return chat(store.newId(), { ...(choice ?? startingChoice(link.state.agents)), ...header })
  }

  function startLesson(subject: string, lesson: string, from?: Header & Choice) {
    const known = lessonChat(subject, lesson)
    if (known) return look(chat(known.id))
    const { lessons = [], mathly, finished } = subjectOf(subject) ?? {}
    const at = lessons.findIndex(part => part.id === lesson)
    if (at < 0) return null
    const { title } = lessons[at]
    const bound = mathly ? { mathly: { kind: "lesson" as const, key: lesson, course: mathly.course, title, courseTitle: mathly.title, subject: mathly.subject } } : {}
    const started = fresh({ subject, title, named: true, lesson, ...(from ? copied(from) : { language: lastLanguage(subject) }), ...bound })
    started.fixLanguage(title)
    started.report((mathly ? courseOpening(lessons[at], { mathly, finished, lessons }) : lessonOpening(lessons[at], lessons[at - 1], lessons[at + 1])) + recall(subject))
    return look(started)
  }

  function recall(subject?: string) {
    const lessons = store.allChats().filter(known => subject && known.subject === subject)
    return recallNote(store.stars(), lessons, new Date(clock.now()))
  }

  function following({ subject, lesson }: Header) {
    const lessons = subjectOf(subject)?.lessons ?? []
    const at = lessons.findIndex(part => part.id === lesson)
    return at < 0 ? undefined : lessons[at + 1]
  }

  function startNext(id: string, message: string) {
    const from = chat(id)
    const card = from.view().messages.find(known => known.id === message && known.role === "next")
    if (!card) return null
    if (card.chat && store.header(card.chat as string)) return look(chat(card.chat as string))
    const header = from.header()
    const next = following(header)
    const started = next ? startLesson(header.subject!, next.id, header) : startSuggested(header, card.title as string, card.mathly as Bound | undefined)
    if (started) from.linkNext(message, started.id)
    return started
  }

  function startSuggested(from: Header & Choice, title: string, suggested?: Bound) {
    const mathly = suggested ?? (from.mathly?.kind === "lesson" ? undefined : (from.mathly ?? undefined))
    const lesson = mathly?.kind === "lesson" ? mathly.key : undefined
    const known = lesson && lessonChat(from.subject, lesson)
    if (known) return look(chat(known.id))
    const started = fresh({ subject: from.subject, title, named: true, ...copied(from), ...(mathly ? { mathly } : {}), ...(lesson ? { lesson } : {}) })
    started.report(nextOpening(from, title) + recall(from.subject))
    return look(started)
  }

  return {
    open: (id: string) => look(chat(id)),
    start: ({ subject = "", choice }: Start = {}) => look(fresh({ subject }, choice)),
    startLesson: (subject: string, lesson: string) => startLesson(subject, lesson),
    startNext,
    picture: pictures.get,
    canAnswer: () => link.state.phase === "ready" || spare.ready(),
    leave() {
      looking?.look(false)
      looking = null
    },
    background() {
      for (const known of chats.values()) known.flush()
      link.background()
    },
    foreground: () => link.foreground(),
    close() {
      leave.forEach(stop => stop())
      for (const known of chats.values()) known.flush()
      link.background()
    },
  }
}
