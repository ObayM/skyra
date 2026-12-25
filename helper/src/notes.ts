import { languageNames } from "./languages.ts"
import { cardRules, cardWriting, problemPhoto, unsetLanguage, workingPhoto, type Field } from "./teacher.ts"

type Told = { language: string; notation: string; field: Field | null; phone?: boolean }

export const addressing = {
  "": "When you write Arabic, address the learner in the masculine (اكتب، أجب), every time, unless they ask otherwise.",
  he: "The learner's pronouns are he/him. When you write Arabic, address him in the masculine (اكتب، أجب), every time.",
  she: "The learner's pronouns are she/her. When you write Arabic, address her in the feminine (اكتبي، أجيبي), every time.",
  they: "The learner's pronouns are they/them. When you write Arabic, address them in the plural (اكتبوا، أجيبوا), every time.",
}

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

const recallNote = `Before this lesson, check what stayed from the earlier ones. Ask about each concept in <recall>, in that order, one ask_exercise with recall: true a turn, before you plan or teach. Say in one short line that these come from earlier lessons, and name no concept and teach nothing before a question. Ask a case or numbers of your own, so they have to work it out rather than recognise it: a numeric or a build where the idea allows, a quiz only when it doesn't. Its skill is the concept word for word. Right: one plain sentence, then the next. Missed: show the step they missed in a few lines, with no second card on it, since it comes back another day. After the last one, start the lesson.`

const closingProblem = (chat: Told) => `The lesson's plan is complete, but don't wrap up yet. First give one full problem that needs several of its ideas together, like the longest question an exam on this would ask, with numbers or a case they haven't seen. Write it in your text, not as a card, and don't say which ideas it needs. When it is worked out in steps (maths, physics, chemistry), ask them to ${chat.phone ? "work it on paper and send a photo of it" : "work it on the pad and press Check my work"}. Otherwise ask for the answer in their own words. Then end your turn. When they answer, find the first step that goes off and let them fix it. Once it is right, or they want to skip it, wrap up in the same turn.`

const backNote = `The learner is back after the break in <back_after> and has likely lost the thread. Before anything else, remind them in two or three plain sentences: what the lesson was working out, the picture behind the idea you were on, and what the last question was asking. If they just answered it, say what their answer means in that picture. Then take one small step, no new idea yet. If their message is about something else, or asks for a recap itself, answer that.`

function cardsNote(chat: Told, text: string) {
  if (text.includes('"plan_complete":true')) return `${closingProblem(chat)} After your wrap-up, call propose_cards with the 3 to 5 cards that matter most (fewer for a short lesson, a few more for a long one), then name the next lesson and call next_lesson.\n${cardRules}`
  if (text.includes("<recall>")) return recallNote
  if (text.includes("<past_lessons>")) return `<past_lessons> lists lessons the learner finished before Skyra had review cards, each with its id, its concepts and where they struggled. Write one short line, then call propose_cards once with 2 to 4 cards per lesson, each with lesson: set to its id.\n${cardRules}`
  if (text.includes("<review_card>")) return `The learner opened this chat beside a saved review card, and their message is about it. It is a narrow panel in the middle of a review, so keep it short. To teach the idea again, take a new way in (a scene when it has a shape), then check it with one exercise. When they ask for a better card, or the card is unclear or wrong, call rewrite_card.\n${cardWriting}`
  if (text.includes("<draft_card>")) return `The learner is adding a review card of their own and wants you to write it. Call rewrite_card once with one card on what they typed, in the language they typed it in, and write no text.\n${cardWriting}`
  if (text.includes("<back_after>")) return backNote
  return ""
}

function withCardsNote(chat: Told, content: string | object[]) {
  const note = typeof content === "string" ? cardsNote(chat, content) : ""
  return note ? `${content}\n\n<teaching_note>${note}</teaching_note>` : content
}

export const withNotes = (chat: Told, content: string | object[]) => withLanguage(chat, withCardsNote(chat, withStuckNote(chat, content)))

export function photoNote({ language }: Told, text: string, working: boolean) {
  return [text, working ? workingPhoto : problemPhoto, language ? "" : unsetLanguage].filter(Boolean).join("\n\n")
}
