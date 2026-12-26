import type { Plan } from "../../../helper/src/wire.ts"
import type { Chat, Star } from "../data/records"
import { nextLesson } from "../../../app/trail.mjs"
import { conceptsOf } from "../live/stars"
import { keyOf } from "../sky/shape"

export type Part = { id: string; title: string; unit?: string; summary?: string; file?: string; from?: number; to?: number; practice?: boolean }
export type Row = { id: string; part: Part; chat: Chat | null; lit: number; total: number; done: boolean }
export type Step = Part & { done: boolean; begun: boolean }
export type Finished = Record<string, { at: string; missed: number }>
export type Records = { chats: Chat[]; stars: Star[]; finished?: Finished; course?: boolean }

const lessonOf = (star: Star) => star.chat || (star.sky ?? "").replace(/^free:/, "")

export function skillsOf(stars: Star[]) {
  const skills = new Map<string, Set<string>>()
  for (const star of stars) {
    const lesson = lessonOf(star)
    if (!skills.has(lesson)) skills.set(lesson, new Set())
    skills.get(lesson)!.add(keyOf(star.skill))
  }
  return skills
}

export function progressOf(chat: Chat, skills: Map<string, Set<string>>) {
  const own = skills.get(chat.id) ?? new Set()
  const concepts = conceptsOf(chat.plan as Plan | undefined)
  if (!concepts.length) return { lit: own.size, total: 0 }
  return { lit: concepts.filter(name => own.has(keyOf(name))).length, total: concepts.length }
}

export function pathOf(subject: string, parts: Part[], { chats, stars, finished = {}, course }: Records) {
  const skills = skillsOf(stars)
  const own = subject ? chats.filter(chat => chat.subject === subject) : []
  const ids = new Set<unknown>(parts.map(({ id }) => id))
  const rows = parts.map((part): Row => {
    const chat = own.find(({ lesson, plan, archived }) => lesson === part.id && (plan || !archived)) ?? null
    const progress = chat ? progressOf(chat, skills) : { lit: 0, total: 0 }
    return { id: part.id, part, chat, ...progress, done: !!finished[part.id] || (progress.total > 0 && progress.lit === progress.total) }
  })
  const going = rows.filter(({ chat, done }) => chat && !done).sort((a, b) => ((a.chat!.updated ?? "") < (b.chat!.updated ?? "") ? 1 : -1))
  const upcoming = course ? rows.find(({ id }) => id === nextLesson(trailOf(rows))?.id) : (going.at(0) ?? rows.find(({ chat, done }) => !chat && !done))
  return {
    rows,
    others: own.filter(({ archived, lesson }) => !archived && !ids.has(lesson)),
    next: upcoming ?? null,
    done: rows.filter(({ done }) => done).length,
    stars: own.reduce((count, { id }) => count + (skills.get(id)?.size ?? 0), 0),
  }
}

export const trailOf = (rows: Row[]): Step[] => rows.map(({ part, chat, done }) => ({ ...part, done, begun: !!chat }))

export function partsLeft(parts: Part[], subject: string, { chats, finished = {} }: Omit<Records, "stars">) {
  const started = new Set(chats.filter(chat => chat.subject === subject && (chat.plan || !chat.archived)).map(chat => chat.lesson))
  return parts.filter(({ id }) => !started.has(id) && !finished[id])
}

export function unitsOf(rows: Row[]) {
  const units: { key: string; title: string; data: Row[] }[] = []
  for (const row of rows) {
    const title = row.part.unit ?? ""
    if (units.at(-1)?.title === title) units.at(-1)!.data.push(row)
    else units.push({ key: `unit ${units.length}`, title, data: [row] })
  }
  return units
}
