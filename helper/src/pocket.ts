import type { Shelf } from "./book.ts"
import { examiner, type Exam } from "./exam.ts"
import { eventOf } from "./lessons.ts"
import { boundFrom, troubleOf, type Mathly } from "./mathly.ts"
import { boundField, boundLesson, mathlyTools } from "./mathlytools.ts"
import { tooLong } from "./memory.ts"
import { addressing, photoNote, withNotes } from "./notes.ts"
import { ApiSession, apiStatus, type Usage } from "./providers/api.ts"
import type { ApiConfig } from "./providers/apiconfig.ts"
import { listLimit } from "./providers/pages.ts"
import { shelfTools } from "./shelf.ts"
import { booksOnPhone, fieldIn, fieldOf, mathlyLines, memoryContext, teacher, withoutBooks } from "./teacher.ts"
import { Teaching } from "./teaching.ts"
import { lessonTools, type Taught } from "./tools.ts"
import type { AgentEvent, Bound, Open, PhoneMessage } from "./wire.ts"

export { apiStatus }
export type PocketConfig = ApiConfig & { model: string }
export type Pocket = ReturnType<typeof openPocket>
export type Subject = { name?: string; field?: string }

type Setup = {
  config: () => PocketConfig | null
  tell: (chat: string, event: AgentEvent) => void
  spent: (usage: Usage) => void
  subject: (id: string) => Subject | null
  shelf: (subject: string) => Shelf | null
  mathly: Mathly
  notes: { read(subject: string): string; write(subject: string, notes: string): string | null }
  log?: (...parts: unknown[]) => void
}
type Pupil = Taught & { bound: Bound | null; script: Promise<string> | null; notation: string; busy: boolean; answered: boolean; stale: boolean; unsent: string; timer: ReturnType<typeof setTimeout> | null; agent: ApiSession }

const joinFor = 80
const mostChats = 8
const effort = "low"

const listed = ({ files }: Shelf) => ({ files: files.slice(0, listLimit), cut: files.length > listLimit })

export function openPocket({ config, tell, spent, subject, shelf, mathly, notes, log = () => {} }: Setup) {
  const pupils = new Map<string, Pupil>()

  function open(message: Open) {
    const { chat: id, language, notation, plan = null, exam = null } = message
    const known = pupils.get(id)
    if (known) return void Object.assign(known, { language, notation, plan })
    makeRoom()
    const place = message.subject ? subject(message.subject) : null
    const bound = exam ? null : boundFrom(message.bound)
    const pupil: Omit<Pupil, "agent"> = {
      id,
      provider: "api",
      folder: null,
      away: !!place,
      phone: true,
      field: boundField(bound) ?? fieldOf(place?.field) ?? fieldIn(place?.name ?? "") ?? "other",
      plan,
      exam: exam as Exam | null,
      review: null,
      bound,
      script: null,
      following: null,
      language,
      notation,
      wrote: false,
      teaching: new Teaching(
        (text, first) => write(id, first && pupils.get(id)!.wrote ? `\n\n${text}` : text),
        () => hear(id, { type: "drawing" }),
      ),
      posed: false,
      card: null,
      padLines: 0,
      photo: false,
      stopping: false,
      busy: false,
      answered: false,
      stale: false,
      unsent: "",
      timer: null,
    }
    pupils.set(id, taughtBy(pupil as Pupil, message, place))
  }

  function taughtBy(pupil: Pupil, { subject: at, guess, pronouns, mathly: wanted }: Open, place: Subject | null) {
    const id = pupil.id as string
    const out = (message: object) => hear(id, message)
    const books = place && shelf(at)
    const library = wanted && mathly.signedIn()
    const ears = {
      log: (...parts: unknown[]) => log("mathly", id, ...parts),
      trouble(error: unknown) {
        log("mathly", id, (error as Error)?.message)
        return troubleOf(error)
      },
    }

    async function script() {
      const lesson = pupil.bound && (await boundLesson(mathly, pupil.bound, ears))
      if (lesson) pupil.following = lesson.following
      if (lesson && !lesson.loaded) pupil.script = null
      return [
        pupil.exam ? examiner(pupil.exam, pupil.field!, false) : teacher({ guess, field: pupil.field!, figures: false }),
        books ? booksOnPhone(place.name ?? "", listed(books)) : lesson ? "" : withoutBooks(place ? (place.name ?? "") : undefined),
        library ? mathlyLines : "",
        addressing[pronouns],
        lesson ? lesson.context : "",
        memoryContext(notes.read(at)),
      ].filter(Boolean).join("\n\n")
    }

    pupil.agent = new ApiSession({
      chat: id,
      resume: id,
      config,
      instructions: () => (pupil.script ??= script()),
      tools: [
        ...lessonTools(pupil, { out, log, keepNotes: text => tooLong(text) ?? notes.write(at, text) }),
        ...(books ? shelfTools(books, (page, last) => out({ type: "reading", chat: id, page, last })) : []),
        ...(library ? mathlyTools(mathly, ears) : []),
      ],
      shows: ["show_scene", "ask_exercise", "work_example"],
      model: config()?.model,
      effort,
      turn: pupil,
      emit: out,
      spent,
      log,
    })
    return pupil
  }

  function makeRoom() {
    for (const [id, { busy }] of pupils) if (pupils.size >= mostChats && !busy) pupils.delete(id)
  }

  function hear(id: string, message: any) {
    const event = eventOf(message)
    if (event?.type === "text") return write(id, event.delta)
    flush(id)
    if (event?.type === "done") rest(id)
    if (event) tell(id, event)
  }

  function rest(id: string) {
    const pupil = pupils.get(id)!
    pupil.teaching.done()
    if (pupil.stale) pupils.delete(id)
    Object.assign(pupil, { busy: false, answered: true, wrote: false, posed: false, photo: false })
  }

  function write(id: string, delta: string) {
    const pupil = pupils.get(id)!
    if (pupil.stopping) return
    pupil.wrote = true
    pupil.unsent += delta
    pupil.timer ??= setTimeout(() => flush(id), joinFor)
  }

  function flush(id: string) {
    const pupil = pupils.get(id)
    if (!pupil?.timer) return
    clearTimeout(pupil.timer)
    const delta = pupil.unsent
    Object.assign(pupil, { timer: null, unsent: "" })
    tell(id, { type: "text", delta })
  }

  function send({ chat, text, language, notation, photo }: Extract<PhoneMessage, { type: "send" }>) {
    const pupil = pupils.get(chat)!
    Object.assign(pupil, { language, notation, busy: true, photo: !!photo?.working })
    if (pupil.bound && !mathly.signedIn()) return refuse(chat)
    if (!photo) return void pupil.agent.send([{ type: "text", text: withNotes(pupil, text) as string }])
    const [words] = withNotes(pupil, [{ type: "text", text: photoNote(pupil, text, photo.working) }]) as [{ type: "text"; text: string }]
    pupil.agent.send([words, { type: "image", data: photo.data, mimeType: "image/jpeg" }])
  }

  function refuse(id: string) {
    hear(id, { type: "error", kind: "mathly_out" })
    hear(id, { type: "done", session: null })
  }

  return {
    knows: (chat: string) => !!pupils.get(chat)?.answered,
    post(message: PhoneMessage) {
      if (message.type === "open") return open(message)
      const pupil = "chat" in message ? pupils.get(message.chat) : null
      if (!pupil) return
      if (message.type === "send") send(message)
      if (message.type === "steer") pupil.agent.steer(message.id, [{ type: "text", text: message.text }])
      if (message.type === "stop") pupil.agent.stop()
      if (message.type === "plan") pupil.plan = message.plan
    },
    forget() {
      for (const [id, pupil] of pupils) {
        if (pupil.busy) pupil.stale = true
        else pupils.delete(id)
      }
    },
  }
}
