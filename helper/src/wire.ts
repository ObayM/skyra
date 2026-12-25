export type Nacl = {
  randomBytes(length: number): Uint8Array
  box: {
    before(theirs: Uint8Array, mine: Uint8Array): Uint8Array
    after(message: Uint8Array, nonce: Uint8Array, shared: Uint8Array): Uint8Array
    open: { after(box: Uint8Array, nonce: Uint8Array, shared: Uint8Array): Uint8Array | null }
  }
}

export type AgentId = "claude" | "codex" | "agy" | "api"
export type Model = { id: string; name: string; efforts: string[]; defaultEffort: string | null }
export type AgentState = { status: "checking" | "missing" | "signed_out" | "ready"; version: string | null; problem?: string; models: Model[] }
export type Agents = Record<AgentId, AgentState>
export type ProblemKind = "folder_gone" | "not_open" | "mathly_out"
export type ErrorKind = "no_claude" | "no_codex" | "no_agy" | "signed_out" | "limit" | "offline" | "folder_gone" | "images" | "unknown"

export type Concept = { name: string; dropped?: boolean; earned?: boolean }
export type Plan = { title: string; concepts: Concept[] }
export type Mark = { number: number; result: "right" | "partly" | "wrong"; concept: string }
export type Exam = { difficulty: "exam" | "hard" | "brutal"; scope: string; count: number; marks: Mark[]; finished: boolean }
export type Choice = { provider: AgentId; model: string; effort: string }
export type Bound = { kind: "lesson" | "unit" | "course"; key?: string; course?: string; unit?: string; title: string; courseTitle?: string; subject?: string }
export type Photo = { data: string; working: boolean }
export type Lesson = { language: string; notation: string }

export type Open = Choice & Lesson & { type: "open"; chat: string; subject: string; resume?: string; plan?: Plan; exam?: Exam; mathly?: boolean; bound?: Bound; guess: boolean; pronouns: "" | "he" | "she" | "they" }

export type PhoneMessage =
  | Open
  | (Lesson & { type: "send"; chat: string; id: string; text: string; photo?: Photo })
  | { type: "steer"; chat: string; id: string; text: string }
  | { type: "stop"; chat: string }
  | { type: "plan"; chat: string; plan: Plan }
  | { type: "close"; chat: string }
  | (Choice & { type: "title"; chat: string; text: string })
  | { type: "ack"; chat: string; seq: number }
  | { type: "resume"; chats: { chat: string; after: number }[] }
  | { type: "picture"; id: string; src: string }
  | { type: "key_kept" }

export type AgentEvent =
  | { type: "ready"; session: string; model: string }
  | { type: "text"; delta: string }
  | { type: "drawing" }
  | { type: "reading"; page: number; last?: number }
  | { type: "scene"; scene: any; title?: string }
  | { type: "exercise"; exercise: any; scene?: any; guess?: boolean; recall?: boolean; probe?: boolean; number?: number; total?: number }
  | { type: "planned"; plan: Plan }
  | { type: "next"; title: string; mathly?: Bound }
  | { type: "cards"; cards: any[] }
  | { type: "rewrite"; cards: any[] }
  | { type: "language"; language: string }
  | { type: "exam_mark"; number: number; total: number; result: Mark["result"]; concept: string }
  | { type: "exam_done"; right: number; partly: number; total: number; weak: string[] }
  | { type: "photo_mark"; box: [number, number, number, number] | null }
  | { type: "place"; page?: number; topic: string }
  | { type: "steered"; id: string }
  | { type: "error"; kind: ErrorKind | ProblemKind; resetsAt?: string }
  | { type: "done"; session: string | null }
  | { type: "title"; title: string }

export type HostMessage =
  | { type: "took"; id: string }
  | { type: "event"; chat: string; seq: number; event: AgentEvent }
  | { type: "lost"; chat: string }
  | { type: "problem"; chat: string; kind: ProblemKind }
  | { type: "agents"; agents: Agents }
  | { type: "key"; preset: string; baseUrl: string; key: string }
  | { type: "picture"; id: string; mime: string; data: string }
  | { type: "picture"; id: string; missing: true }

export type About = { name: string; agents: Agents; subjects: string[] }
export type Welcome = About & { type: "welcome" }

type Writer = "phone" | "host"
type Session = { a: string; s: string; sent: number; heard: number }

export const version = 1
const nonceSize = 24
const chunk = 0x8000
const ticket = /^[A-Za-z0-9+/]{22}==$/

export function toBase64(bytes: Uint8Array) {
  let text = ""
  for (let at = 0; at < bytes.length; at += chunk) text += String.fromCharCode(...bytes.subarray(at, at + chunk))
  return btoa(text)
}

export function fromBase64(text: string) {
  const raw = atob(text)
  const bytes = new Uint8Array(raw.length)
  for (let at = 0; at < raw.length; at++) bytes[at] = raw.charCodeAt(at)
  return bytes
}

function envelope(nacl: Nacl, theirs: Uint8Array, mine: Uint8Array) {
  const shared = nacl.box.before(theirs, mine)
  return {
    seal(value: object) {
      const nonce = nacl.randomBytes(nonceSize)
      const sealed = nacl.box.after(new TextEncoder().encode(JSON.stringify(value)), nonce, shared)
      const body = new Uint8Array(nonceSize + sealed.length)
      body.set(nonce)
      body.set(sealed, nonceSize)
      return toBase64(body)
    },
    open(body: string): any {
      try {
        const bytes = fromBase64(body)
        const opened = nacl.box.open.after(bytes.subarray(nonceSize), bytes.subarray(0, nonceSize), shared)
        return opened && JSON.parse(new TextDecoder().decode(opened))
      } catch {
        return null
      }
    },
  }
}

const freshTicket = (nacl: Nacl) => toBase64(nacl.randomBytes(16))
const begun = (a: string, b: string): Session => ({ a, s: a + b, sent: 0, heard: 0 })

function numbered(session: Session, writer: Writer, message: object) {
  return { ...message, s: session.s, w: writer, n: ++session.sent }
}

function accepts(session: Session | null, writer: Writer, frame: any): session is Session {
  if (!session || frame?.s !== session.s || frame.w !== writer || !Number.isSafeInteger(frame.n) || frame.n <= session.heard) return false
  session.heard = frame.n
  return true
}

function plain({ s, w, n, ...message }: any) {
  return message
}

export function phoneEnd(nacl: Nacl, hostKey: Uint8Array, secretKey: Uint8Array) {
  const { seal, open } = envelope(nacl, hostKey, secretKey)
  let asked: string | null = null
  let session: Session | null = null
  return {
    hello() {
      asked = freshTicket(nacl)
      session = null
      return seal({ type: "hello", v: version, a: asked })
    },
    seal(message: PhoneMessage) {
      return session && seal(numbered(session, "phone", message))
    },
    open(body: string): Welcome | HostMessage | null {
      const frame = open(body)
      if (frame?.type !== "welcome") return accepts(session, "host", frame) ? plain(frame) : null
      if (frame.v !== version || !asked || frame.a !== asked || !ticket.test(frame.b)) return null
      session = begun(asked, frame.b)
      asked = null
      return { type: "welcome", name: frame.name, agents: frame.agents, subjects: frame.subjects }
    },
  }
}

export function hostEnd(nacl: Nacl, phoneKey: Uint8Array, secretKey: Uint8Array, about: () => About) {
  const { seal, open } = envelope(nacl, phoneKey, secretKey)
  let offered: Session | null = null
  let session: Session | null = null

  function welcome(a: unknown) {
    if (typeof a !== "string" || !ticket.test(a) || a === offered?.a || a === session?.a) return null
    const b = freshTicket(nacl)
    offered = begun(a, b)
    return seal({ type: "welcome", v: version, a, b, ...about() })
  }

  return {
    seal(message: HostMessage) {
      return session && seal(numbered(session, "host", message))
    },
    open(body: string): { answer: string } | { message: unknown; fresh: boolean } | null {
      const frame = open(body)
      if (frame?.type === "hello") {
        const answer = frame.v === version && welcome(frame.a)
        return answer ? { answer } : null
      }
      const fresh = accepts(offered, "phone", frame)
      if (fresh) {
        session = offered
        offered = null
      }
      return fresh || accepts(session, "phone", frame) ? { message: plain(frame), fresh } : null
    },
  }
}
