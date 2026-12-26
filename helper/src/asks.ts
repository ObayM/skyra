import type { AgentId, Bound, Concept, Exam, Mark, Open, Photo, PhoneMessage, Plan } from "./wire.ts"

const agents: AgentId[] = ["claude", "codex", "agy", "api"]
const chatId = /^[\w-]{1,80}$/
const anyId = /^[\w-]{8,80}$/
const subjectId = /^[\w-]{0,80}$/
const session = /^[\w-]{1,200}$/
const modelName = /^(\w[\w.:/@[\] -]{0,119})?$/
const effortName = /^[a-z]{0,16}$/
const languageCode = /^([a-z]{2,3})?$/
const picturePath = /^\/(?:figures\/)?[\w-]{1,80}\.(?:png|jpg)$/
const longestText = 400_000
const longestPhoto = 4_000_000
const jpeg = /^\/9j\/[A-Za-z0-9+/]+={0,2}$/
const longestLine = 1_000
const mostChats = 200

function need(fine: boolean): asserts fine {
  if (!fine) throw new Error("bad field")
}

function text(value: unknown, longest: number) {
  need(typeof value === "string" && value.length <= longest)
  return value
}

function shaped(value: unknown, shape: RegExp) {
  need(typeof value === "string" && shape.test(value))
  return value
}

function whole(value: unknown, least: number, most = Number.MAX_SAFE_INTEGER) {
  need(Number.isSafeInteger(value) && (value as number) >= least && (value as number) <= most)
  return value as number
}

function yesNo(value: unknown) {
  need(typeof value === "boolean")
  return value
}

function oneOf<T extends string>(value: unknown, choices: readonly T[]) {
  need(choices.includes(value as T))
  return value as T
}

function list<T>(value: unknown, longest: number, each: (item: any) => T) {
  need(Array.isArray(value) && value.length <= longest)
  return value.map(each)
}

const chatOf = (message: any) => shaped(message.chat, chatId)
const choiceOf = (message: any) => ({ provider: oneOf(message.provider, agents), model: shaped(message.model, modelName), effort: shaped(message.effort, effortName) })
const lessonOf = (message: any) => ({ language: shaped(message.language, languageCode), notation: oneOf(message.notation, ["", "ar", "latin"]) })

function conceptOf(value: any): Concept {
  return { name: text(value?.name, longestLine), ...(value.dropped === true ? { dropped: true } : {}), ...(value.earned === true ? { earned: true } : {}) }
}

function planOf(value: any): Plan {
  return { title: text(value?.title, longestLine), concepts: list(value.concepts, 100, conceptOf) }
}

function markOf(value: any): Mark {
  return { number: whole(value?.number, 1, 200), result: oneOf(value.result, ["right", "partly", "wrong"]), concept: text(value.concept, longestLine) }
}

function examOf(value: any): Exam {
  return {
    difficulty: oneOf(value?.difficulty, ["exam", "hard", "brutal"]),
    scope: text(value.scope, longestLine),
    count: whole(value.count, 1, 200),
    marks: list(value.marks, 200, markOf),
    finished: yesNo(value.finished),
  }
}

function boundOf(value: any): Bound {
  const kind = oneOf(value?.kind, ["lesson", "unit", "course"])
  const said = (name: string) => (value[name] ? { [name]: text(value[name], longestLine) } : {})
  need(!!(kind === "lesson" ? value.key : value.course))
  return { kind, title: text(value.title, longestLine), ...said("key"), ...said("course"), ...said("unit"), ...said("courseTitle"), ...said("subject"), ...(Array.isArray(value.done) ? { done: value.done.slice(0, 500).map((key: unknown) => text(key, longestLine)) } : {}) }
}

function photoOf(value: any): Photo {
  return { data: shaped(text(value?.data, longestPhoto), jpeg), working: yesNo(value.working) }
}

function openOf(message: any): Open {
  return {
    type: "open",
    chat: chatOf(message),
    subject: shaped(message.subject, subjectId),
    ...choiceOf(message),
    ...lessonOf(message),
    guess: yesNo(message.guess),
    pronouns: oneOf(message.pronouns, ["", "he", "she", "they"]),
    ...(message.resume ? { resume: shaped(message.resume, session) } : {}),
    ...(message.plan ? { plan: planOf(message.plan) } : {}),
    ...(message.exam ? { exam: examOf(message.exam) } : {}),
    ...(message.bound ? { bound: boundOf(message.bound) } : {}),
  }
}

const rebuilt: { [T in PhoneMessage["type"]]: (message: any) => PhoneMessage } = {
  open: openOf,
  send: message => ({ type: "send", chat: chatOf(message), id: shaped(message.id, anyId), text: text(message.text, longestText), ...lessonOf(message), ...(message.photo ? { photo: photoOf(message.photo) } : {}) }),
  steer: message => ({ type: "steer", chat: chatOf(message), id: shaped(message.id, anyId), text: text(message.text, longestText) }),
  stop: message => ({ type: "stop", chat: chatOf(message) }),
  plan: message => ({ type: "plan", chat: chatOf(message), plan: planOf(message.plan) }),
  close: message => ({ type: "close", chat: chatOf(message) }),
  title: message => ({ type: "title", chat: chatOf(message), text: text(message.text, longestText), ...choiceOf(message) }),
  ack: message => ({ type: "ack", chat: chatOf(message), seq: whole(message.seq, 0) }),
  resume: message => ({ type: "resume", chats: list(message.chats, mostChats, item => ({ chat: chatOf(item ?? {}), after: whole(item.after, 0) })) }),
  key_kept: () => ({ type: "key_kept" }),
  picture: message => ({ type: "picture", id: shaped(message.id, anyId), src: shaped(message.src, picturePath) }),
}

export function checked(message: any): PhoneMessage | null {
  if (!Object.hasOwn(rebuilt, message?.type)) return null
  try {
    return rebuilt[message.type as PhoneMessage["type"]](message)
  } catch {
    return null
  }
}
