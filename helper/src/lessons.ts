import { existsSync } from "node:fs"
import { join } from "node:path"
import { Outbox } from "./outbox.ts"
import { placeOf } from "./subjects.ts"
import type { AgentEvent, AgentId, HostMessage, Open, PhoneMessage, Plan } from "./wire.ts"

type Line = { [field: string]: any }
type Lesson = { line: Line; live: boolean; replying: boolean; stale: boolean; closing: boolean; failed: boolean }
type Of<T extends PhoneMessage["type"]> = Extract<PhoneMessage, { type: T }>

const mostIds = 5_000
const forwarded = ["ready", "text", "drawing", "reading", "scene", "exercise", "planned", "next", "cards", "rewrite", "language", "exam_mark", "exam_done", "place", "photo_mark", "steered", "error", "done", "title"]

const choiceOf = ({ provider, model, effort, guess, pronouns, folder }: Line) => JSON.stringify([provider, model, effort, guess, pronouns, folder])

export function eventOf({ chat, message, ...event }: any): AgentEvent | null {
  return forwarded.includes(event.type) ? event : null
}

export class Lessons {
  readonly outbox: Outbox
  private readonly lessons = new Map<string, Lesson>()
  private readonly taken = new Set<string>()

  constructor(
    private readonly device: string,
    private readonly dir: string,
    private readonly write: (line: Line) => void,
    private readonly tell: (message: HostMessage) => void,
  ) {
    this.outbox = new Outbox(tell, chat => !!this.lessons.get(chat)?.replying)
  }

  get replying() {
    return [...this.lessons.values()].some(lesson => lesson.replying)
  }

  open({ chat, subject, resume, plan, exam, mathly, bound, type, ...choice }: Open) {
    const place = placeOf(this.dir, subject) ?? (bound ? placeOf(this.dir, "") : null)
    if (!place) return this.tell({ type: "problem", chat, kind: "folder_gone" })
    if (bound && !existsSync(join(this.dir, "mathly.json"))) return this.tell({ type: "problem", chat, kind: "mathly_out" })
    const line: Line = { type, phone: true, chat: this.keyOf(chat), ...place, ...choice, resume, plan, exam, mathly, bound }
    const old = this.lessons.get(chat)
    if (!old) {
      this.lessons.set(chat, { line, live: false, replying: false, stale: false, closing: false, failed: false })
      return this.start(chat)
    }
    const { line: before } = old
    old.closing = false
    old.line = { ...line, exam: before.exam ?? exam, plan: before.plan, ...(before.provider === line.provider ? { resume: before.resume ?? resume } : {}) }
    if (plan) this.plan(chat, plan)
    if (old.live && choiceOf(before) === choiceOf(line)) return
    if (old.replying) old.stale = true
    else this.start(chat)
  }

  send({ chat, id, text, language, notation, photo }: Of<"send">) {
    const lesson = this.take(chat, id)
    if (!lesson) return
    Object.assign(lesson.line, { language, notation })
    lesson.closing = false
    if (!lesson.live) this.start(chat)
    lesson.replying = true
    this.outbox.begin(chat)
    this.write({ type: "send", chat: this.keyOf(chat), text, language, notation, ...(photo ? { photo } : {}) })
  }

  steer({ chat, id, text }: Of<"steer">) {
    if (this.take(chat, id)?.replying) this.write({ type: "steer", chat: this.keyOf(chat), id, text })
  }

  stop(chat: string) {
    if (this.lessons.get(chat)?.replying) this.write({ type: "stop", chat: this.keyOf(chat) })
  }

  plan(chat: string, plan: Plan) {
    const lesson = this.lessons.get(chat)
    if (!lesson) return
    lesson.line.plan = plan
    if (lesson.live) this.write({ type: "plan", chat: this.keyOf(chat), plan })
  }

  close(chat: string) {
    const lesson = this.lessons.get(chat)
    if (lesson?.replying) lesson.closing = true
    else if (lesson) this.shut(chat, lesson)
  }

  title({ type, chat, text, provider, model, effort }: Of<"title">) {
    this.write({ type, chat: this.keyOf(chat), text, provider, model, effort })
  }

  hear(chat: string, message: any) {
    const event = eventOf(message)
    if (!event) return
    const lesson = this.lessons.get(chat)
    if (lesson) this.learn(lesson, event)
    this.outbox.say(chat, event)
    if (lesson && event.type === "done") this.settle(chat, lesson)
  }

  signedIn(provider: AgentId) {
    for (const lesson of this.lessons.values()) if (lesson.line.provider === provider && !lesson.replying) lesson.live = false
  }

  childEnded() {
    for (const [chat, lesson] of this.lessons) {
      lesson.live = false
      if (!lesson.replying) continue
      this.hear(chat, { type: "error", kind: "unknown" })
      this.hear(chat, { type: "done", session: null })
    }
  }

  end() {
    for (const [chat, lesson] of this.lessons) this.shut(chat, lesson)
    this.outbox.clear()
  }

  private readonly keyOf = (chat: string) => `${this.device}-${chat}`

  private take(chat: string, id: string) {
    const lesson = this.lessons.get(chat)
    const known = this.taken.has(id)
    if (!lesson && !known) return void this.tell({ type: "problem", chat, kind: "not_open" })
    this.taken.add(id)
    if (this.taken.size > mostIds) this.taken.delete(this.taken.values().next().value!)
    this.tell({ type: "took", id })
    return known ? undefined : lesson
  }

  private start(chat: string) {
    const lesson = this.lessons.get(chat)!
    if (lesson.failed) this.write({ type: "check", provider: lesson.line.provider })
    lesson.live = true
    lesson.failed = lesson.stale = false
    this.write(Object.fromEntries(Object.entries(lesson.line).filter(([, value]) => value !== undefined && value !== "")))
  }

  private shut(chat: string, lesson: Lesson) {
    this.lessons.delete(chat)
    if (lesson.live) this.write({ type: "close", chat: this.keyOf(chat) })
  }

  private learn(lesson: Lesson, event: AgentEvent) {
    const { line } = lesson
    if ((event.type === "ready" || event.type === "done") && event.session) line.resume = event.session
    if (event.type === "exam_done" && line.exam) line.exam = { ...line.exam, finished: true }
    if (event.type === "exam_mark" && line.exam) line.exam = { ...line.exam, marks: [...line.exam.marks, { number: event.number, result: event.result, concept: event.concept }] }
    if (event.type !== "error") return
    lesson.failed = event.kind.startsWith("no_") || event.kind === "signed_out"
    if (lesson.failed && !lesson.replying) lesson.live = false
  }

  private settle(chat: string, lesson: Lesson) {
    lesson.replying = false
    if (lesson.failed) lesson.live = false
    if (lesson.closing) this.shut(chat, lesson)
    else if (lesson.stale) this.start(chat)
  }
}
