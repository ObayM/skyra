import type { Card, Chat, Star, Subject } from "../../src/data/records"
import type { Records } from "../../src/sky/groups"

export const today = "2026-12-24"

const words = ["force", "energy", "limit", "slope", "orbit", "charge", "bond", "wave", "field", "قوة", "طاقة", "ميل", "root", "angle", "phase", "mass"]
const subjectNames = ["Physics", "الرياضيات", "Chemistry", "Biology", "History of science", "الفيزياء"]

export const card = (id: string, chat: string, concept: string, due: string, more: Partial<Card> = {}) => ({ id, chat, concept, due, front: "", back: "", created: "", last: "2026-12-20", stability: 3, difficulty: 5, reps: 0, lapses: 0, reviewed: "", start: {}, ...more }) as Card

export function sample(subjectCount: number, lessonCount: number, starsEach = 8): Records {
  const subjects: Subject[] = subjectNames.slice(0, subjectCount).map((name, i) => ({ id: `s${i}`, name, created: `2026-01-0${i + 1}` }))
  const chats: Chat[] = []
  const stars: Star[] = []
  for (let i = 0; i < lessonCount; i++) {
    const id = `chat-${i}`
    const names = Array.from({ length: 1 + ((i * 5) % starsEach) }, (_, k) => `${words[(i * 7 + k * 3) % words.length]} ${i}-${k}`)
    const lit = i % 4 === 0 ? names.slice(0, Math.ceil(names.length / 2)) : names
    const day = String(1 + (i % 28)).padStart(2, "0")
    const plan = i % 3 ? { concepts: names.map((name, k) => ({ name, ...(k === 3 ? { dropped: true } : {}) })) } : undefined
    chats.push({ id, title: `Lesson ${i} about ${words[i % words.length]}`, created: `2026-03-${day}T0${i % 10}:00`, updated: `2026-04-${day}T0${i % 10}:00`, subject: i % (subjectCount + 1) === subjectCount ? "" : `s${i % (subjectCount + 1)}`, plan })
    for (const skill of [...lit, ...(i % 5 === 1 ? [`aside ${i}`] : [])]) stars.push({ skill, chat: id, sky: id, at: `2026-04-${day}` })
  }
  return { chats, stars, subjects, cards: [] }
}
