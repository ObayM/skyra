import type { AgentEvent, Choice, ErrorKind as Failure, Exam, PhoneMessage, Plan, ProblemKind } from "../../../helper/src/wire.ts"
import type { Chat, Message } from "../data/records"

export type Outgoing = Extract<PhoneMessage, { chat: string }>
export type ErrorKind = Failure | ProblemKind | "cut"
export type Said = Message & { role: string }
export type Mathly = { kind?: string; key?: string; course?: string; title?: string; courseTitle?: string; subject?: string }
export type Header = Chat & Partial<Choice> & { language?: string; lesson?: string; plan?: Plan | null; exam?: Pick<Exam, "difficulty" | "scope" | "count"> | null; mathly?: Mathly | null; page?: number; topic?: string; named?: boolean; unseen?: boolean }

export type Steer = { id: string; text: string; taken?: boolean }
export type Shot = { name: string; working?: boolean }
export type Turn = { id: string; text: string; before: number; photo?: Shot; after: string; to?: "computer" | "key"; taken?: boolean; halted?: boolean; reopened?: boolean; restored?: boolean }
export type Local = {
  host: string
  sessions: Record<string, string>
  seen: Record<string, number>
  behind: Record<string, number>
  known: string[]
  heard: number
  turn: Turn | null
  steering: Steer[]
  queued: string[]
  owed: { text: string; exercise?: string } | null
  draft: string
  after: Record<string, string>
  keyed?: boolean
}

export const blankLocal = (host: string): Local => ({ host, sessions: {}, seen: {}, behind: {}, known: [], heard: 0, turn: null, steering: [], queued: [], owed: null, draft: "", after: {} })

export type Reliable = Extract<Outgoing, { type: "send" | "steer" }>

export type Talk = {
  host: string
  phase(): "connecting" | "ready" | "away" | "signedOut"
  post(message: Outgoing): boolean
  deliver(message: Reliable): void
  withdraw(id: string): boolean
  follow(chat: string, heard: number): void
  saved(chat: string, seq: number): void
}

export type Spare = {
  ready(): boolean
  name(): string
  knows(chat: string): boolean
  post(message: Outgoing): boolean
}
