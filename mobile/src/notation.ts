import { firstLanguage, mathNotation } from "../../app/lesson.mjs"
import type { Card, Chat, Message } from "./data/records"
import type { Store } from "./data/store"

type Notation = "ar" | "latin"

const subjectOf = (store: Store, id?: string) => store.subjects().find(subject => subject.id === id)

export const notationOf = (store: Store, card: Card): Notation =>
  mathNotation(/[\u0600-\u06ff]/.test((card.concept ?? "") + card.front) ? "ar" : "en", subjectOf(store, card.subject))

export const lessonNotation = (store: Store, chat: Chat, messages: Message[]): Notation =>
  mathNotation(chat.language || firstLanguage(messages), subjectOf(store, chat.subject))
