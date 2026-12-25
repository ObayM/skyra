import type { Message, Step, ToStage } from "./contract"

type Lesson = Extract<ToStage, { type: "lesson" }>
type Growth = Extract<ToStage, { type: "grow" }>

const messagesOf = ({ messages, reply }: Step) => (reply ? [...messages, reply] : messages)

export function grown(lesson: Lesson, { steps, messages, notation, title, tail, canAsk }: Growth): Lesson {
  const known = new Map(lesson.steps.flatMap(messagesOf).map(message => [message.id, message]))
  const before = new Map(lesson.steps.map(step => [step.id, step]))
  for (const message of messages) known.set(message.id, posedAsBefore(message, known.get(message.id)))
  const next = steps.map(({ id, messages, reply }) => {
    const step: Step = { id, messages: messages.map(message => known.get(message)!), reply: reply ? known.get(reply) : undefined }
    const old = before.get(id)
    return old && isSame(old, step) ? old : step
  })
  return { ...lesson, steps: next, notation, title, tail, canAsk }
}

const posedAsBefore = (message: Message, old?: Message) => (old?.pose && message.pose ? { ...message, pose: old.pose } : message)

const isSame = (old: Step, step: Step) =>
  old.reply === step.reply && old.messages.length === step.messages.length && old.messages.every((message, at) => message === step.messages[at])
