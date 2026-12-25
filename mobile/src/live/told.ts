import { handoff, movedOn } from "../../../app/handoff.mjs"
import type { Plan } from "../../../helper/src/wire.ts"
import type { Said } from "./shape"

const mostPart = 600
const asRecorded = (message: { role: string } & Record<string, unknown>) =>
  message.role === "exercise" ? { ...message, pose: JSON.stringify(message.pose), progress: JSON.stringify(message.progress) } : message

export function handingOver(text: string, messages: Said[], seen: number | undefined, movedAt: number | undefined, plan: Plan | null) {
  const note: string = handoff(movedOn(messages.map(asRecorded), movedAt), movedAt ?? seen, plan)
  return [note, text].filter(Boolean).join("\n\n")
}

export function partNote(text: string) {
  const part = text.replace(/\s+/g, " ").trim()
  return `<reading>The learner asks while reading this earlier part of the lesson: "${part.length > mostPart ? `${part.slice(0, mostPart)}...` : part}"</reading>`
}

export const didntClickNote = (prompt: string) => `<didnt_click>${prompt}</didnt_click>`

const rounded = (value: unknown) => (typeof value === "number" ? Math.round(value * 1000) / 1000 : value)

function sceneLine(title: string, values: Record<string, unknown>) {
  const { "#step": step, ...rest } = Object.fromEntries(Object.entries(values).map(([name, value]) => [name, rounded(value)]))
  return `${JSON.stringify(title || "scene")}: ${JSON.stringify(typeof step === "number" ? { ...rest, step: step + 1 } : rest)}`
}

export function sceneState(moved: Map<string, Record<string, unknown>>, messages: Said[]) {
  const lines = [...moved].flatMap(([id, values]) => {
    const scene = messages.find(message => message.id === id)
    return scene ? [sceneLine(scene.title as string, values)] : []
  })
  return lines.length ? `<scene_state>\n${lines.join("\n")}\n</scene_state>` : ""
}

export function titleFrom(text: string) {
  let phrase = ""
  for (const word of text.trim().split(/\s+/)) {
    if (phrase && phrase.length + word.length >= 48) break
    phrase = phrase ? `${phrase} ${word}` : word
  }
  phrase = phrase.replace(/[\s.,;:!?؟،]+$/, "")
  return phrase.charAt(0).toUpperCase() + phrase.slice(1)
}

const photoTexts = {
  en: { problem: "Photo of a problem", working: "Photo of my working" },
  ar: { problem: "صورة مسألة", working: "صورة حلّي" },
}

export const photoText = (working: boolean, language: string) => photoTexts[language === "ar" ? "ar" : "en"][working ? "working" : "problem"]

const speakers: Record<string, string> = { learner: "Learner", check: "Learner", agent: "Teacher" }

export function excerptOf(messages: Said[]) {
  const lines: string[] = []
  let room = 1500
  for (const { role, text } of messages) {
    if (room <= 0) break
    if (!speakers[role] || typeof text !== "string" || !text) continue
    lines.push(`${speakers[role]}: ${text.slice(0, room)}`)
    room -= text.length
  }
  return lines.some(line => line.startsWith("Learner")) ? lines.join("\n\n") : ""
}
