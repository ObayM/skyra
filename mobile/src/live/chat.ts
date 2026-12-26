import { behindOf } from "../../../app/handoff.mjs"
import { firstLanguage, languageOf, mathNotation } from "../../../app/lesson.mjs"
import { backNote, heldStars } from "../../../app/recall.mjs"
import type { AgentEvent, Bound, Choice, Open, Plan, ProblemKind } from "../../../helper/src/wire.ts"
import type { Draft, Fields, Star } from "../data/records"
import type { Store } from "../data/store"
import type { Clock } from "../data/sync"
import { answered, drafted, finishesItself, hinted, resultOf, revealed } from "./exercise"
import type { Pose, Progress } from "./exercise"
import { blankLocal } from "./shape"
import type { ErrorKind, Header, Local, Mathly, Outgoing, Said, Shot, Spare, Talk } from "./shape"
import { inPlan, skyOf } from "./stars"
import { didntClickNote, handingOver, partNote, photoText, sceneState, titleFrom } from "./told"

type Options = { id: string; store: Store; talk: Talk; spare: Spare; nameOf: (choice: Choice) => string; clock: Clock; language: () => string; readPhoto: (name: string) => string | null; fresh?: Partial<Header> & Choice; onDone: () => void; onTitle: (title: string) => void }
type Proposal = { dropped?: number[]; saved?: number; replaced?: boolean }
export type LiveChat = ReturnType<typeof openChat>
export type View = ReturnType<LiveChat["view"]>

const lazily = 400
const patience = 3_000
const signInTroubles = ["signed_out", "no_claude", "no_codex", "no_agy"]

export function openChat({ id, store, talk, spare, nameOf, clock, language, readPhoto, fresh, onDone, onTitle }: Options) {
  const listeners = new Set<(message: string | null) => void>()
  const moved = new Map<string, Fields>()
  let header = {} as Header & Choice
  let patch: Partial<Header> = {}
  let messages: Said[] = []
  let written = new Map<string, Said>()
  let lit: Star[] = []
  let local = blankLocal(talk.host)
  let nextAgent: { choice: Choice; byLearner: boolean; name: string } | null = null
  let picked = false
  let waiting = false
  let streaming = false
  let reading = 0
  let looking = false
  let saving = false
  let stale = false
  let opened = ""
  let back = ""
  let aside = ""
  let cancelLazy: (() => void) | null = null
  let lazyQuietly = true
  let cancelWaiting: (() => void) | null = null
  let shown: ReturnType<typeof viewNow> | null = null

  const busy = () => local.turn !== null
  const now = () => new Date(clock.now()).toISOString()
  const kept = (list = messages) => list.filter(message => message.role !== "error")
  const failed = () => messages.at(-1)?.role === "error"
  const agent = (): Choice => ({ provider: header.provider, model: header.model, effort: header.effort })
  const speaker = () => (local.keyed ? "key" : header.provider)
  const post = (message: Outgoing) => (local.keyed ? spare : talk).post(message)
  const subject = () => store.subjects().find(known => known.id === header.subject) 
  const notation = () => mathNotation(header.language, subject() ?? (header.mathly ? { name: header.mathly.subject ?? "" } : null)) as "ar" | "latin"
  const taught = () => ({ language: header.language ?? "", notation: notation() })
  const sky = () => skyOf([...store.stars(), ...lit], id)

  if (fresh) begin(fresh)
  else load()
  talk.follow(id, local.heard)

  function begin(fields: Partial<Header> & Choice) {
    const at = new Date(clock.now()).toISOString()
    change({ title: "", named: false, unseen: false, pinned: false, archived: false, subject: "", page: 0, topic: "", created: at, updated: at, ...fields })
  }

  function load() {
    const saved = store.local<Local>(id)
    if (saved?.host === talk.host) local = { ...blankLocal(talk.host), ...saved }
    header = { provider: "claude", model: "sonnet", effort: "low", ...store.header(id), id } as Header & Choice
    messages = store.chat(id) as Said[]
    written = new Map(messages.map(message => [message.id, message]))
    if (!header.language) change({ language: firstLanguage(messages) || undefined })
    local.behind = behindOf(messages, local.known, local.seen, local.behind)
    waiting = local.turn !== null
    if (local.turn) local.turn.restored = true
  }

  function change(fields: Partial<Header>) {
    header = { ...header, ...fields }
    patch = { ...patch, ...fields }
  }

  function touch() {
    back = (header.updated && backNote(header.updated, new Date(clock.now()))) || back
    change({ updated: now() })
  }

  function tell(message: string | null = null) {
    shown = null
    for (const listener of [...listeners]) listener(message)
  }

  function add(message: { role: string } & Fields) {
    const pos = Math.max(clock.now(), (messages.at(-1)?.pos ?? -1) + 1)
    messages = [...messages, { ...message, id: store.newId(), pos }]
  }

  function amend(message: string, fields: Fields) {
    messages = messages.map(known => (known.id === message ? { ...known, ...fields } : known))
  }

  const find = (message: string, role: string) => messages.find(known => known.id === message && known.role === role)

  function save({ quietly = false, cards = [] as Draft[] } = {}) {
    cancelLazy?.()
    cancelLazy = null
    lazyQuietly = true
    const mine = kept()
    if (!mine.length && !header.title) return
    if (!quietly) touch()
    const ids = new Set(mine.map(message => message.id))
    local.known = [...ids]
    saving = true
    store.saveChat(id, {
      fields: Object.keys(patch).length ? patch : undefined,
      messages: mine.filter(message => written.get(message.id) !== message),
      gone: [...written.keys()].filter(message => !ids.has(message)),
      stars: lit,
      cards,
      local,
    })
    saving = false
    patch = {}
    lit = []
    written = new Map(mine.map(message => [message.id, message]))
    talk.saved(id, local.heard)
  }

  function saveSoon(quietly = false) {
    lazyQuietly &&= quietly
    cancelLazy ??= clock.after(lazily, flush)
  }

  function flush() {
    if (cancelLazy) save({ quietly: lazyQuietly })
  }

  function catchUp() {
    const trouble = failed() ? messages.at(-1)! : null
    stale = false
    save({ quietly: true })
    load()
    if (trouble) messages = [...messages, trouble]
    tell()
  }

  function arrived() {
    if (saving) return
    if (busy()) stale = true
    else catchUp()
  }

  function starred(): Plan | null {
    const { earned } = sky()
    return header.plan ? { title: header.plan.title, concepts: header.plan.concepts.map(concept => ({ ...concept, ...(earned(concept.name) ? { earned: true } : {}) })) } : null
  }

  function examSoFar(): Pick<Open, "exam"> {
    if (!header.exam) return {}
    const marks = messages.filter(message => message.role === "mark").map(({ number, result, concept }) => ({ number, result, concept }))
    return { exam: { ...header.exam, marks, finished: messages.some(message => message.role === "exam_done") } as Open["exam"] }
  }

  function warm() {
    if (!busy() && !local.keyed) open()
  }

  function open(again = false) {
    const fixed = { subject: header.subject ?? "", ...agent(), guess: store.setting("guessFirst") !== "false", pronouns: store.setting("pronouns") as Open["pronouns"] }
    if (!again && !local.keyed && opened === JSON.stringify(fixed)) return
    const resume = local.sessions[speaker()]
    const plan = starred()
    const bound = header.mathly ?? wholeCourse()
    const sent = post({ type: "open", chat: id, ...fixed, ...taught(), ...examSoFar(), ...(bound ? { bound: { ...bound, done: Object.keys(subject()?.finished ?? {}) } } : {}), ...(resume ? { resume } : {}), ...(plan ? { plan } : {}) })
    opened = sent ? JSON.stringify(fixed) : ""
  }

  function wholeCourse(): Bound | null {
    const known = subject()?.mathly as Mathly | undefined
    return known ? { kind: "course", ...known } : null
  }

  function tellPlan() {
    const plan = starred()
    if (plan) post({ type: "plan", chat: id, plan })
  }

  function fixLanguage(text: string, otherwise = language()) {
    if (!header.language) change({ language: languageOf(store.setting("language"), text, otherwise) || undefined })
  }

  function dropNote() {
    if (failed()) messages = messages.slice(0, -1)
  }

  function ask(text: string, before: Said[], { context = "", photo }: { context?: string; photo?: Shot } = {}) {
    touch()
    aside = context
    const said = [header.exam ? "" : back, sceneState(moved, messages), context, text].filter(Boolean).join("\n\n")
    moved.clear()
    back = ""
    waiting = true
    local.turn = { id: store.newId(), after: messages.at(-1)!.id, before: kept(before).length, text: said, ...(photo ? { photo } : {}) }
    if (!route()) save()
    tell()
  }

  function route(patient = true) {
    const { turn } = local
    if (!turn || turn.taken || turn.halted) return false
    const phase = talk.phase()
    if (phase === "ready" && turn.to !== "computer") return give("computer")
    if (phase === "ready" || !spare.ready()) return false
    if (phase !== "connecting" || !patient) return give("key")
    cancelWaiting ??= clock.after(patience, () => {
      cancelWaiting = null
      route(false)
    })
    return false
  }

  function give(to: "computer" | "key") {
    const keyed = to === "key"
    cancelWaiting?.()
    cancelWaiting = null
    if (keyed) talk.withdraw(local.turn!.id)
    if (keyed !== !!local.keyed) changeSides(keyed)
    open()
    local.turn = { ...local.turn!, to, after: messages.at(-1)!.id, ...(keyed ? { taken: true } : {}) }
    save()
    if (keyed) spare.post(sending())
    else talk.deliver(sending())
    deliverSteers()
    tell()
    return true
  }

  function changeSides(keyed: boolean) {
    local.keyed = keyed
    opened = ""
    add({ role: "switch", text: keyed ? spare.name() : nameOf(agent()) })
  }

  function sending() {
    const { id: turn, text, before, photo } = local.turn!
    const known = local.keyed && !spare.knows(id) ? "" : speaker()
    const said = handingOver(text, kept().slice(0, before), local.seen[known], local.behind[known], starred())
    return { type: "send" as const, chat: id, id: turn, text: said, ...taught(), ...photoSent(photo) }
  }

  function deliverSteers() {
    for (const { id: steer, text, taken } of local.steering) {
      const message = { type: "steer" as const, chat: id, id: steer, text }
      if (taken) continue
      if (!local.keyed) talk.deliver(message)
      else {
        spare.post(message)
        took(steer)
      }
    }
  }

  function redeliver() {
    const { turn } = local
    if (turn?.to === "key") return breakOff("cut")
    if (turn?.to && !turn.taken) talk.deliver(sending())
    route()
    if (turn?.to) deliverSteers()
  }

  function photoSent(photo?: Shot) {
    const data = photo && readPhoto(photo.name)
    return data ? { photo: { data, working: !!photo.working } } : {}
  }

  function send(words: string, part?: { step: string; text: string }, photo?: Shot): void {
    if (busy()) return queue(words)
    fixLanguage(words, photo && !words ? "" : undefined)
    const text = words || photoText(!!photo?.working, header.language || language())
    if (!header.title) change({ title: titleFrom(text) })
    say(text, { after: part?.step, context: part && partNote(part.text), photo })
  }

  function say(text: string, { after, context, photo }: { after?: string; context?: string; photo?: Shot }) {
    dropNote()
    add({ role: "learner", text, ...(photo ? { photo } : {}) })
    if (after) local.after[messages.at(-1)!.id] = after
    ask(text, messages.slice(0, -1), { context, photo })
  }

  function report(result: string, exercise?: string) {
    if (busy()) {
      local.owed = { text: result, exercise }
      return save()
    }
    warm()
    tellPlan()
    add({ role: "result", text: result })
    if (exercise) local.after[messages.at(-1)!.id] = exercise
    ask(result, messages.slice(0, -1))
  }

  function steer(text: string) {
    if (!busy()) return send(text)
    if (speaker() === "agy") return queue(text)
    local.steering = [...local.steering, { id: store.newId(), text }]
    save({ quietly: true })
    if (local.turn!.to) deliverSteers()
    tell()
  }

  function queue(text: string): void {
    if (!busy()) return send(text)
    local.queued = [...local.queued, text]
    save({ quietly: true })
    tell()
  }

  function unqueue(at: number) {
    local.queued = local.queued.filter((_, index) => index !== at)
    save({ quietly: true })
    tell()
  }

  function stop() {
    if (!local.turn) return
    local.turn = { ...local.turn, halted: true }
    if (!local.turn.to || (talk.withdraw(local.turn.id) && !local.turn.restored)) return finish(null, false)
    if (!local.turn.taken) talk.deliver(sending())
    save({ quietly: true })
    post({ type: "stop", chat: id })
  }

  function retry() {
    if (busy()) return
    const at = messages.findLastIndex(message => ["learner", "result"].includes(message.role))
    if (at < 0) return
    dropNote()
    ask(messages[at].text as string, messages.slice(0, at), { context: aside, photo: messages[at].photo as Shot | undefined })
  }

  function agentReady(provider: string) {
    if (!busy() && header.provider === provider && failed() && signInTroubles.includes(messages.at(-1)!.kind as string)) retry()
  }

  function took(taken: string) {
    if (local.turn?.id === taken) local.turn = { ...local.turn, taken: true }
    else if (local.steering.some(steer => steer.id === taken)) local.steering = local.steering.map(steer => (steer.id === taken ? { ...steer, taken: true } : steer))
    else return
    save({ quietly: true })
    tell()
  }

  function connected() {
    if (local.turn?.halted && !local.keyed) talk.post({ type: "stop", chat: id })
    else if (looking) warm()
    route()
  }

  function fail(kind: ErrorKind, resetsAt = "") {
    add({ role: "error", kind, resetsAt })
  }

  function breakOff(kind: ErrorKind) {
    const { turn } = local
    if (!turn) return
    talk.withdraw(turn.id)
    fail(kind)
    finish(null, false)
  }

  function lost() {
    if (local.turn?.taken && !local.keyed) breakOff("cut")
  }

  function problem(kind: ProblemKind) {
    if (local.keyed) return
    opened = ""
    const { turn } = local
    if (!turn) return
    if (kind !== "not_open") return breakOff(kind)
    if (turn.halted) return finish(null, false)
    if (turn.taken || turn.reopened) return breakOff("unknown")
    local.turn = { ...turn, reopened: true }
    give("computer")
  }

  function finish(session: string | null, told = true) {
    const known = speaker()
    const { turn, steering, queued } = local
    cancelWaiting?.()
    cancelWaiting = null
    for (const steer of steering) talk.withdraw(steer.id)
    lightMarks()
    if (session) local.sessions[known] = session
    if (told && !failed()) {
      local.seen[known] = kept().length
      delete local.behind[known]
    }
    const unread = steering.map(steer => steer.text)
    const putBack = turn?.halted || failed()
    if (putBack) local.draft = [...unread, ...queued, local.draft].filter(Boolean).join("\n\n")
    Object.assign(local, { turn: null, steering: [], queued: putBack ? [] : [...unread, ...queued] })
    reading = 0
    waiting = false
    streaming = false
    change({ unseen: !looking })
    save()
    if (nextAgent) choose(nextAgent.choice, nextAgent.byLearner, nextAgent.name)
    if (stale) catchUp()
    if (!failed()) carryOn()
    if (!busy() && !looking) close()
    tell()
    onDone()
  }

  function carryOn() {
    const { owed, queued } = local
    local.owed = null
    if (owed) report(owed.text, owed.exercise)
    if (busy() || !queued.length) return
    local.queued = queued.slice(1)
    send(queued[0])
  }

  function close() {
    if (busy()) return
    opened = ""
    if (!local.keyed) talk.post({ type: "close", chat: id })
  }

  function look(on: boolean) {
    looking = on
    if (on && header.unseen) {
      change({ unseen: false })
      save({ quietly: true })
    }
    if (on) warm()
    else close()
  }

  function choose(choice: Choice, byLearner: boolean, name: string) {
    nextAgent = busy() && choice.provider !== header.provider ? { choice, byLearner, name } : null
    if (nextAgent) return tell()
    const switching = messages.length > 0 && choice.provider !== header.provider
    change(choice)
    picked ||= byLearner
    if (switching) noteSwitch(name)
    save()
    if (looking) warm()
    tell()
  }

  function noteSwitch(name: string) {
    dropNote()
    if (messages.at(-1)?.role === "switch") messages = messages.slice(0, -1)
    if (messages.length && local.seen[header.provider] !== messages.length) add({ role: "switch", text: name })
  }

  function rename(title: string) {
    if (!title.trim()) return
    change({ title: title.trim(), named: true })
    save({ quietly: true })
    tell()
  }

  function useSubject(chosen: string) {
    if (messages.length || chosen === header.subject) return
    change({ subject: chosen })
    if (looking) warm()
    tell()
  }

  function lightMarks() {
    const from = messages.findIndex(message => message.id === local.turn?.after) + 1
    for (const { role, star, concept } of messages.slice(from)) if (role === "mark" && star && !sky().has(concept as string)) light(concept as string)
  }

  function light(skill: string) {
    lit = [...lit, { skill, sky: id, chat: id, subject: header.subject ?? "", at: now() }]
  }

  function askedOnCard() {
    const last = messages.findLast(message => message.role === "mark" || (message.role === "exercise" && !(message.pose as Pose).guess))
    return last?.role === "exercise"
  }

  const show = (message: { role: string } & Fields) => {
    waiting = false
    streaming = true
    add(message)
  }

  const hold = (message: { role: string } & Fields) => {
    add(message)
    waiting = true
  }

  function receive(delta: string) {
    waiting = false
    streaming = true
    const last = messages.at(-1)!
    if (last.role !== "agent" || last.id === local.turn?.after) {
      add({ role: "agent", text: delta })
      return null
    }
    amend(last.id, { text: (last.text as string) + delta })
    return last.id
  }

  function steered(taken: string) {
    const steer = local.steering.find(known => known.id === taken)
    if (!steer) return
    local.steering = local.steering.filter(known => known !== steer)
    streaming = false
    aside = ""
    hold({ role: "learner", text: steer.text })
    local.turn = { ...local.turn!, after: messages.at(-1)!.id }
  }

  function planned(plan: Plan) {
    const first = !header.plan
    if (first) change({ title: plan.title.trim() || header.title, named: true })
    change({ plan })
    tellPlan()
    if (first) hold({ role: "plan", text: "" })
  }

  function propose(cards: unknown[]) {
    for (const { id: earlier, role, progress } of messages) {
      const { saved, replaced } = (progress ?? {}) as Proposal
      if (role === "cards" && saved === undefined && !replaced) amend(earlier, { progress: { ...(progress as Proposal), replaced: true } })
    }
    hold({ role: "cards", cards, progress: {} })
  }

  function boxPhoto(box: number[] | null) {
    const sent = messages.findLast(message => message.role === "learner" && message.photo)
    if (sent && box) amend(sent.id, { photo: { ...(sent.photo as Shot), box } })
  }

  function examMark({ number, total, result, concept }: Extract<AgentEvent, { type: "exam_mark" }>) {
    const star = result === "right" && !!concept && !askedOnCard() && !sky().has(concept)
    hold({ role: "mark", number, result, concept, total, ...(star ? { star } : {}) })
  }

  function happen(event: AgentEvent) {
    if (event.type !== "ready" && event.type !== "drawing") reading = 0
    switch (event.type) {
      case "ready":
        if (event.session) local.sessions[speaker()] = event.session
        return
      case "drawing":
        waiting = true
        return
      case "reading":
        reading = event.page
        return
      case "scene":
        return show({ role: "scene", scene: event.scene, title: event.title ?? "" })
      case "exercise": {
        const { type, ...pose } = event
        return show({ role: "exercise", pose, progress: {} })
      }
      case "planned":
        return planned(event.plan)
      case "next":
        return add({ role: "next", title: event.title, ...(event.mathly ? { mathly: event.mathly } : {}) })
      case "cards":
        return propose(event.cards)
      case "language":
        return change({ language: event.language || header.language })
      case "photo_mark":
        return boxPhoto(event.box)
      case "exam_mark":
        return examMark(event)
      case "exam_done":
        return hold({ role: "exam_done", right: event.right, partly: event.partly, total: event.total, weak: event.weak ?? [] })
      case "place":
        return change({ topic: event.topic, ...(event.page ? { page: event.page } : {}) })
      case "steered":
        return steered(event.id)
      case "error":
        return fail(event.kind, event.resetsAt)
    }
  }

  function endsParagraph(message: string | null, delta: string) {
    const { text } = messages.at(-1)!
    return message === null || (text as string).indexOf("\n\n", (text as string).length - delta.length - 1) >= 0
  }

  function hear(seq: number, event: AgentEvent) {
    if (seq <= local.heard) return
    local.heard = seq
    if (event.type === "title") {
      save({ quietly: true })
      return onTitle(event.title)
    }
    if (local.keyed || (!busy() && event.type !== "ready")) return save({ quietly: true })
    take(event)
  }

  function take(event: AgentEvent) {
    if (event.type === "done") return finish(event.session)
    if (event.type === "text") {
      reading = 0
      const message = receive(event.delta)
      if (endsParagraph(message, event.delta)) save()
      return tell(message)
    }
    happen(event)
    save({ quietly: ["ready", "reading", "drawing"].includes(event.type) })
    tell()
  }

  function record(message: string, progress: object) {
    amend(message, { progress })
    saveSoon()
    tell(message)
  }

  function conclude(message: string, pose: Pose, progress: Progress) {
    const planned = progress.star ? inPlan(header.plan, pose.exercise.skill) : ""
    if (progress.star) light(planned || pose.exercise.skill)
    if (progress.held) lit = [...lit, ...heldStars(store.stars(), pose.exercise.skill, lessonsOf(), new Date(clock.now())).map(({ id: _, ...star }: Fields) => star as Star)]
    record(message, progress)
    if (progress.outcome) report(resultOf(pose, progress, !!planned && sky().completes(header.plan)), message)
  }

  const lessonsOf = () => store.allChats().filter(known => known.subject === header.subject).map(known => known.id)

  function onExercise(message: string, act: (pose: Pose, progress: Progress) => void) {
    const { pose, progress = {} }: Fields = find(message, "exercise") ?? {}
    if (pose && !(progress as Progress).outcome) act(pose as Pose, progress as Progress)
  }

  function newStar(skill: string) {
    const planned = inPlan(header.plan, skill)
    return planned ? !sky().earned(planned) : !sky().has(skill)
  }

  function answer(message: string, given: unknown) {
    onExercise(message, (pose, progress) => conclude(message, pose, answered(pose, progress, given, { exam: !!header.exam, newStar: () => newStar(pose.exercise.skill) })))
  }

  function onCards(message: string, act: (cards: (Draft & { lesson?: string })[], progress: Proposal) => void) {
    const { cards, progress = {} }: Fields = find(message, "cards") ?? {}
    if (cards && (progress as Proposal).saved === undefined) act(cards as Draft[], progress as Proposal)
  }

  function keepCards(message: string) {
    onCards(message, (cards, progress) => {
      const chosen = cards.filter((_, at) => !progress.dropped?.includes(at)).map(({ lesson, ...card }) => ({ ...card, subject: header.subject ?? "", chat: lesson || id }))
      amend(message, { progress: { ...progress, saved: chosen.length } })
      save({ cards: chosen })
      tell()
    })
  }

  function viewNow() {
    const { title = "", plan = null, exam = null, page = 0, topic = "" } = header
    return {
      id,
      title,
      messages,
      busy: busy(),
      waiting,
      streaming,
      reading,
      sent: !local.turn || !!local.turn.taken,
      subject: header.subject ?? "",
      language: header.language ?? "",
      notation: notation(),
      plan: plan && starred(),
      exam,
      page,
      topic,
      agent: nextAgent?.choice ?? agent(),
      canSteer: speaker() !== "agy",
      keyed: !!local.keyed,
      steering: local.steering.map(steer => steer.text),
      queued: local.queued,
      draft: local.draft,
      after: local.after,
    }
  }

  return {
    id,
    failed,
    view: () => (shown ??= viewNow()),
    onChange(listener: (message: string | null) => void) {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    },
    send,
    report,
    steer,
    queue,
    unqueue,
    stop,
    retry,
    choose,
    rename,
    useSubject,
    fixLanguage,
    answer,
    draftAnswer(message: string, value: unknown) {
      onExercise(message, (pose, progress) => (finishesItself(pose, value) ? answer(message, value) : record(message, drafted(pose, progress, value))))
    },
    hint: (message: string) => onExercise(message, (pose, progress) => record(message, hinted(pose, progress))),
    showAnswer: (message: string) => onExercise(message, (pose, progress) => conclude(message, pose, revealed(progress))),
    didntClick(message: string, words: string) {
      onExercise(message, ({ exercise }) => {
        if (!busy()) say(words, { after: message, context: didntClickNote(exercise.prompt) })
      })
    },
    moveScene: (message: string, values: Fields) => void moved.set(message, values),
    keepCards,
    dropCard(message: string, at: number) {
      onCards(message, (_, { dropped = [], ...progress }) => record(message, { ...progress, dropped: dropped.includes(at) ? dropped.filter(known => known !== at) : [...dropped, at] }))
    },
    editCard(message: string, at: number, fields: Partial<Draft>) {
      onCards(message, cards => {
        amend(message, { cards: cards.map((card, index) => (index === at ? { ...card, ...fields } : card)) })
        save()
        tell(message)
      })
    },
    linkNext(message: string, chat: string) {
      amend(message, { chat })
      save({ quietly: true })
      tell(message)
    },
    keepDraft(text: string) {
      local.draft = text
      shown = null
      saveSoon(true)
    },
    flush,
    header: () => header,
    picked: () => picked,
    look,
    hear,
    hearKey: (event: AgentEvent) => void (local.keyed && busy() && take(event)),
    took,
    lost,
    problem,
    connected,
    left: () => void route(),
    agentReady,
    arrived,
    redeliver,
  }
}
