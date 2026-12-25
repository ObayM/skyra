import { readFileSync } from "node:fs"
import { join } from "node:path"
import * as Answers from "../../../app/answers.mjs"
import * as Handoff from "../../../app/handoff.mjs"
import * as Lesson from "../../../app/lesson.mjs"
import * as Recall from "../../../app/recall.mjs"
import { modelName } from "../../src/live/agents"

const read = (name: string) => readFileSync(join(import.meta.dir, "../../../app", name), "utf8")

function bring(self: any, file: string, globals: Record<string, unknown>) {
  const functions = [...read(file).matchAll(/^    function (\w+)\([\s\S]*?\n    }\n/gm)].map(([source, name]) => `self.${name} = ${source}`)
  new Function("self", ...Object.keys(globals), `with (self) {\n${functions.join("\n")}\n}`)(self, ...Object.values(globals))
  return self
}

function listModel() {
  const rows: any[] = []
  return {
    get count() {
      return rows.length
    },
    get: (at: number) => rows[at],
    append: (row: object) => void rows.push({ ...row }),
    setProperty: (at: number, name: string, value: unknown) => void (rows[at][name] = value),
    remove: (at: number) => void rows.splice(at, 1),
    clear: () => void rows.splice(0),
  }
}

const parsed = (value: unknown) => (typeof value === "string" ? JSON.parse(value) : value)
const stored = ({ scene, pose, progress, ...message }: any) =>
  JSON.parse(JSON.stringify({ ...message, ...(scene ? { scene: parsed(scene) } : {}), ...(pose ? { pose: parsed(pose) } : {}), ...(progress ? { progress: parsed(progress) } : {}) }))

const localKeys = ["messages", "session", "sessions", "seen", "behind", "known", "cwd", "replying"]

export function openDesktopChat({ id, subject, choice, teaching = "follow", language = "en" }: { id: string; subject: any; choice: { provider: string; model: string; effort: string }; teaching?: string; language?: string }) {
  const said: string[] = []
  const kept: any[] = []
  let file: any = null
  let ids = 0

  const ChatStore = { newId: () => `d${++ids}`, save: (chat: any) => (file = chat), saveStars() {}, notesFile: () => "", freeDir: "/free" }
  const Agent = new Proxy({ send: (_: string, text: string) => void said.push(text) }, { get: (known: any, name) => known[name] ?? (() => {}) })
  const Reviews = { keep: (cards: any[], chat: string, subject: string) => void kept.push(...cards.map(card => ({ ...card, chat, subject }))) }
  const quiet = { start() {}, stop() {}, restart() {}, running: false }
  const qsTr = (text: string) => text

  const Sky = bring({ stars: [], landing: "", flying() {}, get index() { return this.buildIndex(this.stars) } }, "Sky.qml", { ChatStore, Recall })
  const chat = bring({
    chatId: id, review: "", ...choice, picked: false, title: "", named: false, unseen: false, pinned: false, archived: false, sessions: {}, seen: {}, behind: {}, cwd: subject?.folder ?? "/free",
    subject: subject?.id ?? "", lesson: "", language: "", teaching, subjects: subject ? [subject] : [], oldBook: {}, plan: null, mathly: null, exam: null, marks: [], examEnd: null, page: 0, topic: "",
    reading: 0, created: "", updated: "", back: "", waiting: false, streaming: false, aside: "", checking: false, typedCheck: false, settled: 0, turnStart: 0, pending: "", owed: "", steering: [], queued: [], added: [], movedScenes: [],
    steers: 0, halted: false, nextAgent: null, draft: "", stale: false, messages: listModel(), dirty: false, flusher: quiet, saver: quiet, rewritten() {},
    get session() { return this.sessions[this.provider] ?? "" },
    get subjectEntry() { return subject ?? null },
    get folder() { return subject?.folder ?? "" },
    get subjectName() { return subject?.name ?? "" },
    get notation() { return Lesson.mathNotation(this.language, this.subjectEntry) },
    get busy() { return this.waiting || this.streaming },
    get started() { return this.messages.count > 0 },
  }, "Chat.qml", { Agent, ChatStore, Sky, Reviews, Lesson, Handoff, Recall, Language: { current: language }, qsTr })

  function rename(title: string) {
    if (!title.trim()) return
    Object.assign(chat, { title: title.trim(), named: true })
    chat.save(true)
  }

  function hear({ type, ...event }: any) {
    const handlers: Record<string, () => void> = {
      ready: () => event.session && chat.keepSession(event.session),
      text: () => chat.receive(event.delta),
      drawing: () => chat.draw(),
      reading: () => chat.read(event.page),
      scene: () => chat.show(JSON.stringify(event.scene), event.title ?? ""),
      exercise: () => chat.pose(JSON.stringify(event)),
      planned: () => {
        if (!chat.plan) rename(event.plan.title)
        chat.planned(event.plan)
      },
      next: () => chat.suggest(event.title, ""),
      cards: () => chat.propose(event.cards),
      language: () => chat.setLanguage(event.language),
      photo_mark: () => chat.boxPhoto(event.box ?? []),
      exam_mark: () => chat.examMark(event),
      exam_done: () => chat.examDone(event),
      place: () => chat.place(event.page ?? 0, event.topic),
      steered: () => chat.steered(event.id),
      error: () => chat.fail(event.kind, event.resetsAt ?? ""),
      done: () => {
        chat.unseen = false
        chat.finish(event.session ?? "")
      },
      title: () => event.title && !chat.named && rename(event.title),
    }
    handlers[type]()
  }

  function exercise(at: number) {
    const card: any = {
      pose: JSON.parse(chat.messages.get(at).text), progress: JSON.parse(chat.messages.get(at).progress), chatId: id, subject: chat.subject, plan: chat.plan, exam: !!chat.exam, starless: false,
      column: { forceLayout() {} }, learnedStar: null, flying: false,
      recorded: (progress: any) => chat.record(at, progress), finished: (result: string) => chat.report(result),
      get exercise() { return this.pose.exercise },
      get guess() { return !!this.pose.guess },
      get recall() { return !!this.pose.recall },
      get probe() { return !!this.pose.probe },
      get worked() { return this.exercise.kind === "worked" },
      get example() { return this.worked && Answers.isExample(this.exercise) },
      get quiz() { return this.exercise.kind === "quiz" },
      get numeric() { return this.exercise.kind === "numeric" },
      get placing() { return !this.quiz && !this.numeric },
      get reaching() { return this.exercise.kind === "reach" },
      get stepping() { return this.exercise.kind === "moves" || (this.worked && !this.example) || !!this.exercise.path },
      get tries() { return this.progress.tries ?? [] },
      get outcome() { return this.progress.outcome ?? "" },
      get done() { return this.outcome !== "" },
      get misses() { return this.stepping ? Answers.wrongPicks(this.exercise, this.draft) : this.tries.filter((given: any) => !this.isRight(given)).length },
      get allowed() { return this.exam ? 1 : this.quiz ? Math.min(2, this.exercise.options.length - 1) : 3 },
      get hintsSeen() { return this.progress.hints ?? 0 },
      get draft() { return this.progress.draft ?? Answers.emptyPlacement(this.exercise) },
    }
    return bring(card, "Exercise.qml", { Answers, Sky, qsTr })
  }

  return {
    chat,
    said,
    kept,
    hear,
    exercise,
    rename,
    stars: () => Sky.stars,
    header: () => stored(Object.fromEntries(Object.entries(file).filter(([key]) => !localKeys.includes(key)))),
    messages: () => file.messages.map(stored),
    choose: (choice: any, agents: any) => chat.choose(choice, true, modelName(agents, choice)),
  }
}
