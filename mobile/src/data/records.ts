export type Fields = Record<string, unknown>
export type Grade = 1 | 2 | 3 | 4

export type Change = { kind: string; id: string; at: number; deleted: boolean; data?: unknown }

export type Schedule = { last: string; due: string; stability: number; difficulty: number; reps: number; lapses: number; reviewed: string }

export type Draft = {
  front: string
  back: string
  subject?: string
  chat?: string
  concept?: string
  versions?: { front: string; back: string }[]
  frontScene?: unknown
  backScene?: unknown
  frontPicture?: string
  backPicture?: string
}

export type SavedCard = Draft & { id: string; created: string; start: Omit<Schedule, "reviewed"> & { reviewed?: string }; skipped?: string }
export type Card = SavedCard & Schedule
export type Answer = { id: string; card: string; at: string; day: string; grade: Grade; days: number; repeat?: boolean }
export type Subject = Fields & { id: string; name: string; created?: string }
export type Star = Fields & { skill: string; chat?: string; sky?: string; at?: string; held?: string }
export type Message = Fields & { id: string; pos: number; role?: string }
export type Chat = Fields & { id: string; title?: string; created?: string; updated?: string; subject?: string }
export type Picture = { path: string; sha: string }

const isText = (value: unknown) => typeof value === "string"
const isNumber = (value: unknown) => Number.isFinite(value)
const isDay = (value: unknown) => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)
const isSha = (value: unknown) => typeof value === "string" && /^[0-9a-f]{64}$/.test(value)
export const isFields = (value: unknown): value is Fields => typeof value === "object" && value !== null && !Array.isArray(value)

const isStart = (value: unknown) =>
  isFields(value) && isDay(value.last) && isDay(value.due) && [value.stability, value.difficulty, value.reps, value.lapses].every(isNumber)

const shapes = new Map<string, (data: Fields, id: string) => boolean>([
  ["card", (data, id) => data.id === id && [data.front, data.back, data.created].every(isText) && isStart(data.start)],
  ["review", (data, id) => data.id === id && [data.card, data.at].every(isText) && isDay(data.day) && [1, 2, 3, 4].includes(data.grade as number) && isNumber(data.days)],
  ["subject", data => isText(data.name)],
  ["file", data => isText(data.subject) && isText(data.path) && isSha(data.sha)],
  ["chat", () => true],
  ["message", data => isText(data.chat) && isFields(data.message)],
  ["stroke", data => isText(data.chat) && isFields(data.stroke)],
  ["typed", () => true],
  ["star", data => isText(data.skill)],
  ["memory", data => isText(data.text)],
  ["setting", data => isText(data.value)],
])

export function understood(kind: string, id: string, data: unknown): data is Fields {
  return isFields(data) && (shapes.get(kind)?.(data, id) ?? false)
}

export function ownerOf(kind: string, id: string, data: unknown) {
  if (kind === "stroke" || kind === "file") return id.split("/")[0]
  const owner = isFields(data) ? { message: data.chat, review: data.card }[kind] : null
  return typeof owner === "string" ? owner : null
}

export function changeOf(value: unknown): Change | null {
  if (!isFields(value)) return null
  const { kind, id, at, deleted, data = null } = value
  if (typeof kind !== "string" || typeof id !== "string" || !Number.isSafeInteger(at)) return null
  return { kind, id, at: at as number, deleted: deleted === true, data }
}
