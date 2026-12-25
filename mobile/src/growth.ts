import type { Message } from "./data/records"

export type Step = { id: string; messages: Message[]; reply?: Message }
export type Tail = { at: number; says: string; busy: boolean; held: string[] }
export type LessonOrder = { type: "lesson"; id: string; steps: Step[]; at: number; notation: "ar" | "latin"; title: string; tail?: Tail; canAsk?: boolean }

const messagesOf = ({ messages, reply }: Step) => (reply ? [...messages, reply] : messages)
const outlineOf = ({ id, messages, reply }: Step) => ({ id, messages: messages.map(message => message.id), reply: reply?.id })
const same = (one: unknown, other: unknown) => one === other || JSON.stringify(one) === JSON.stringify(other)

export function growth(before: LessonOrder, after: LessonOrder) {
  const known = new Map(before.steps.flatMap(messagesOf).map(message => [message.id, message]))
  const messages = after.steps.flatMap(messagesOf).filter(message => !same(known.get(message.id), message))
  const { steps, at, notation, title, tail, canAsk } = after
  const outline = steps.map(outlineOf)
  const still = !messages.length && at === before.at && title === before.title && notation === before.notation && same(tail, before.tail) && canAsk === before.canAsk && same(outline, before.steps.map(outlineOf))
  return still ? null : { type: "grow" as const, steps: outline, messages, notation, title, tail, canAsk, ...(at === before.at ? {} : { at }) }
}
