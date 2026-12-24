import { cardRules, cardWriting, problemPhoto, unsetLanguage, workingPhoto, type Field } from "./teacher.ts"

type Told = { language: string; notation: string; field: Field | null }

export const addressing = {
  "": "When you write Arabic, address the learner in the masculine (اكتب، أجب), every time, unless they ask otherwise.",
  he: "The learner's pronouns are he/him. When you write Arabic, address him in the masculine (اكتب، أجب), every time.",
  she: "The learner's pronouns are she/her. When you write Arabic, address her in the feminine (اكتبي، أجيبي), every time.",
  they: "The learner's pronouns are they/them. When you write Arabic, address them in the plural (اكتبوا، أجيبوا), every time.",
}

export const languageNames = new Intl.DisplayNames(["en"], { type: "language" })

function withLanguage(chat: Told, content: string | object[]) {
  if (!/^[a-z]{2,3}$/.test(chat.language)) return content
  const notation = chat.notation === "ar" ? "<math_notation>arabic</math_notation>\n" : ""
  const tag = `<lesson_language>${languageNames.of(chat.language)}</lesson_language>\n${notation}\n`
  if (typeof content === "string") return tag + content
  return content.map((block: any, i) => (i === 0 && block.type === "text" ? { ...block, text: tag + block.text } : block))
}

const missedCard = /<exercise_result>\{.*"result":"(out_of_tries|asked_for_answer)"/
const lost = /مش فاهم|مفهمتش|تهت|مش واضح|\bI'?m lost\b|\b(don'?t|do not) (get|understand)\b|\bconfus/i

function stuckNote(text: string) {
  if (missedCard.test(text)) return "They missed this card. Before any new card, show the step they missed, in a scene set to their answer if the idea has a shape."
  if (/<exercise_result>\{.*"matches_your_answer":false/.test(text)) return "Their guess was off. If the idea has a shape, the scene that shows why comes next."
  if (!text.includes("<exercise_result>") && lost.test(text)) return "They say they're lost. If the idea has a shape, show it in a scene before more words."
  return ""
}

function withStuckNote(chat: Told, content: string | object[]) {
  const note = typeof content === "string" && chat.field !== "languages" ? stuckNote(content) : ""
  return note ? `${content}\n\n<teaching_note>${note}</teaching_note>` : content
}

function cardsNote(text: string) {
  if (text.includes('"plan_complete":true')) return `The lesson's plan is complete. After your wrap-up, call propose_cards with the 3 to 5 cards that matter most (fewer for a short lesson, a few more for a long one), then name the next lesson and call next_lesson.\n${cardRules}`
  if (text.includes("<past_lessons>")) return `<past_lessons> lists lessons the learner finished before Skyra had review cards, each with its id, its concepts and where they struggled. Write one short line, then call propose_cards once with 2 to 4 cards per lesson, each with lesson: set to its id.\n${cardRules}`
  if (text.includes("<review_card>")) return `The learner opened this chat beside a saved review card, and their message is about it. It is a narrow panel in the middle of a review, so keep it short. To teach the idea again, take a new way in (a scene when it has a shape), then check it with one exercise. When they ask for a better card, or the card is unclear or wrong, call rewrite_card.\n${cardWriting}`
  if (text.includes("<draft_card>")) return `The learner is adding a review card of their own and wants you to write it. Call rewrite_card once with one card on what they typed, in the language they typed it in, and write no text.\n${cardWriting}`
  return ""
}

function withCardsNote(content: string | object[]) {
  const note = typeof content === "string" ? cardsNote(content) : ""
  return note ? `${content}\n\n<teaching_note>${note}</teaching_note>` : content
}

export const withNotes = (chat: Told, content: string | object[]) => withLanguage(chat, withCardsNote(withStuckNote(chat, content)))

export function photoNote({ language }: Told, text: string, working: boolean) {
  return [text, working ? workingPhoto : problemPhoto, language ? "" : unsetLanguage].filter(Boolean).join("\n\n")
}
