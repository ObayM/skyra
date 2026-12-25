import { after, between, isDue } from "../../../app/reviews.mjs"
import type { Card, Chat, Star, Subject } from "../data/records"
import { keyOf } from "./shape"

export type SkyStar = { id: string; lesson: string; skill: string; planned: boolean; dropped: boolean; held: boolean; cards: Card[]; due: string[]; back: number | null }
export type SkyLesson = { id: string; title: string; subject: string; started: string; stars: SkyStar[]; extras: SkyStar[] }
export type Group = { id: string; name: string; lessons: SkyLesson[] }
export type Records = { chats: Chat[]; stars: Star[]; subjects: Subject[]; cards: Card[] }

type Concept = { name: string; dropped?: boolean }

const compare = (a = "", b = "") => (a < b ? -1 : a > b ? 1 : 0)
const lessonOf = (star: Star) => star.chat || (star.sky ?? "").replace(/^free:/, "")
const conceptsOf = (chat: Chat) => (chat.plan as { concepts?: Concept[] } | null | undefined)?.concepts ?? null

function gathered<Item>(items: Item[], keyOfItem: (item: Item) => string) {
  const buckets = new Map<string, Item[]>()
  for (const item of items) {
    const key = keyOfItem(item)
    if (buckets.has(key)) buckets.get(key)!.push(item)
    else buckets.set(key, [item])
  }
  return buckets
}

const cardKey = (chat: string, skill: string) => `${chat}\n${keyOf(skill)}`

function daysUntil(card: Card, today: string) {
  const due: string = card.due > today ? card.due : after(today, 1)
  return between(today, due) as number
}

export function groupsOf({ chats, stars, subjects, cards }: Records, today: string, freeStudy: string): Group[] {
  const earned = gathered(stars, lessonOf)
  const cardsOf = gathered(cards, card => cardKey(card.chat ?? "", card.concept ?? ""))

  const held = new Set(stars.filter(star => star.held).map(star => cardKey(lessonOf(star), star.skill)))

  const starOf = (chat: Chat, skill: string, planned: boolean, dropped = false): SkyStar => {
    const id = cardKey(chat.id, skill)
    const own = cardsOf.get(id) ?? []
    const due = own.filter(card => isDue(card, today)).map(card => card.id)
    return { id, lesson: chat.id, skill, planned, dropped, held: held.has(id), cards: own, due, back: due.length ? 0 : own.length ? Math.min(...own.map(card => daysUntil(card, today))) : null }
  }

  const lessonFrom = (chat: Chat, subject: string): SkyLesson => {
    const own = earned.get(chat.id) ?? []
    const concepts = conceptsOf(chat)
    const lit = new Set(own.map(star => keyOf(star.skill)))
    const kept = new Set(concepts?.filter(concept => !concept.dropped).map(concept => keyOf(concept.name)))
    return {
      id: chat.id,
      title: chat.title || freeStudy,
      subject,
      started: chat.created || chat.updated || "",
      stars: concepts ? concepts.map(({ name, dropped }) => starOf(chat, name, !lit.has(keyOf(name)), !!dropped)) : own.map(star => starOf(chat, star.skill, false)),
      extras: concepts ? own.filter(star => !kept.has(keyOf(star.skill))).map(star => starOf(chat, star.skill, false)) : [],
    }
  }

  const known = new Set(subjects.map(subject => subject.id))
  const shown = chats.filter(chat => !chat.archived || earned.has(chat.id)).sort((a, b) => compare(b.updated, a.updated))
  const bySubject = gathered(shown, chat => (known.has(chat.subject ?? "") ? chat.subject! : ""))
  const lastUsed = (subject: Subject) => bySubject.get(subject.id)?.find(chat => !chat.archived)?.updated ?? subject.created
  const groupOf = (id: string, name: string) => ({ id, name, lessons: (bySubject.get(id) ?? []).map(chat => lessonFrom(chat, name)).sort((a, b) => compare(a.started, b.started)) })

  const groups = [...subjects].sort((a, b) => compare(lastUsed(b), lastUsed(a))).map(({ id, name }) => groupOf(id, name))
  return bySubject.has("") ? [...groups, groupOf("", freeStudy)] : groups
}

export const starsIn = (lesson: SkyLesson) => [...lesson.stars.filter(star => !star.dropped), ...lesson.extras]
export const litIn = (groups: Group[]) => groups.flatMap(group => group.lessons.flatMap(starsIn)).filter(star => !star.planned).length
