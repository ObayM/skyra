import { z } from "../vendor/agent.js"
import { compileScene, figureName } from "./scene.ts"

type Card = {
  concept: string
  front: string
  back: string
  front_scene?: string
  back_scene?: string
  front_picture?: string
  back_picture?: string
  versions?: { front: string; back: string }[]
  lesson?: string
}

const look = (side: string) => `Only when the card is about something you look at: Limn source for one scene block shown under the ${side}`
const picture = (side: string) => `Only when the card is about a figure from the book: the src crop_figure gave, like /figures/ab12.png, shown under the ${side}`

export const cardFields = {
  concept: z.string().describe("The concept it reviews, the plan's name for it word for word when it has one, in plain text with no $...$"),
  front: z.string().describe("The question: one idea, short, able to stand alone months from now. Markdown and $...$ math"),
  back: z.string().describe("The answer, as short as it can be. Markdown and $...$ math"),
  front_scene: z.string().optional().describe(`${look("question")}. It must not give the answer away`),
  back_scene: z.string().optional().describe(look("answer")),
  front_picture: z.string().optional().describe(`${picture("question")}. It must not give the answer away`),
  back_picture: z.string().optional().describe(picture("answer")),
  versions: z.array(z.object({ front: z.string(), back: z.string() })).optional().describe("Only for a card that asks to work something out: 2 to 4 more versions with other numbers or cases, so each review asks a new one"),
}

export function cardsProblem(cards: Card[], most: number) {
  if (cards.length < 1 || cards.length > most) return `Offer 1 to ${most} cards at a time. You gave ${cards.length}.`
  const blank = cards.findIndex(card => !card.concept.trim() || !card.front.trim() || !card.back.trim())
  if (blank >= 0) return `Card ${blank + 1} needs a concept, a question and an answer.`
  const odd = cards.findIndex(card => card.versions && (card.versions.length > 4 || card.versions.some(v => !v.front.trim() || !v.back.trim())))
  if (odd >= 0) return `Card ${odd + 1} can have up to 4 versions, each with a question and an answer.`
  const crowded = cards.findIndex(card => (card.front_scene && card.front_picture) || (card.back_scene && card.back_picture))
  if (crowded >= 0) return `Card ${crowded + 1} can show a scene or a picture on a side, not both.`
  return null
}

async function sideOf(source: string | undefined, src: string | undefined, name: "front" | "back") {
  if (source?.trim()) {
    const compiled = await compileScene(source)
    return "error" in compiled ? compiled : { [`${name}Scene`]: compiled.scene }
  }
  if (!src?.trim()) return {}
  const picture = figureName(src.trim())
  return picture ? { [`${name}Picture`]: picture } : { error: `There is no picture "${src}". Give the src from crop_figure.` }
}

export async function builtCards(cards: Card[]): Promise<{ cards: object[] } | { error: string }> {
  const built = []
  for (const [i, { front_scene, back_scene, front_picture, back_picture, ...card }] of cards.entries()) {
    const front = await sideOf(front_scene, front_picture, "front")
    const back = await sideOf(back_scene, back_picture, "back")
    for (const [side, name] of [[front, "question"], [back, "answer"]] as const) if ("error" in side) return { error: `Card ${i + 1}, ${name}: ${side.error}` }
    built.push({ ...card, ...front, ...back })
  }
  return { cards: built }
}
