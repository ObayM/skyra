import { languageNames } from "./languages.ts"
import { cardRules, cardWriting, problemPhoto, unsetLanguage, workingPhoto, type Field } from "./teacher.ts"

type Told = { language: string; notation: string; field: Field | null; phone?: boolean; exam?: unknown }

export const addressing = {
  "": "When you write Arabic, address the learner in the masculine (اكتب، أجب), every time, unless they ask otherwise.",
  he: "The learner's pronouns are he/him. When you write Arabic, address him in the masculine (اكتب، أجب), every time.",
  she: "The learner's pronouns are she/her. When you write Arabic, address her in the feminine (اكتبي، أجيبي), every time.",
  they: "The learner's pronouns are they/them. When you write Arabic, address them in the plural (اكتبوا، أجيبوا), every time.",
}

export const dialect = "When the lesson is in Arabic, write the Arabic the learner writes: once they write Egyptian, answer in simple Egyptian, on cards too, and stay in it. Keep the book's terms as they are."

function withLanguage(chat: Told, content: string | object[]) {
  if (!/^[a-z]{2,3}$/.test(chat.language)) return content
  const notation = chat.notation === "ar" ? "<math_notation>arabic</math_notation>\n" : ""
  const tag = `<lesson_language>${languageNames.of(chat.language)}</lesson_language>\n${notation}\n`
  if (typeof content === "string") return tag + content
  return content.map((block: any, i) => (i === 0 && block.type === "text" ? { ...block, text: tag + block.text } : block))
}

const letter = "[\\u0600-\\u06ff]"
const lostWords = [
  String.raw`\b(?:i['’]?m|i am|still)(?: \w+){0,2} lost\b|\byou(?:['’]ve)? lost me\b`,
  String.raw`(?:^|[.,!?\n]\s*|\bi (?:\w+ )?|\bstill )(?:do|did)(?:n['’]?t| not) (?:\w+ )?(?:get|understand)\b(?! (?:\d|\$|the same|the right|an? ))`,
  String.raw`\bi (?:\w+ )?(?:can['’]?t|cannot) understand\b`,
  String.raw`(?:n['’]?t|\bnot)(?: really| quite)? click(?:ed|ing)?\b(?! (?:on|the|it|that|this|any|anything|a|my|your)\b)`,
  String.raw`(?:^|[.!?\n]\s*|\bbut )(?:(?:it|this|that|none of (?:it|this)|the \w+)(?: \w+)? )?(?:makes? no sense|(?:do|does|did)(?:n['’]?t| not) make (?:any )?sense)\b`,
  String.raw`(?<!not |n['’]t )\bconfus(?:ed|ing)\b`,
  String.raw`(?:مش|مو|مب|ماني|مانيش|لست) فاهم|(?:مش|مو) واضح|(?:مش|مو|غير) مفهوم`,
  String.raw`(?<!${letter})(?:لم|لا|ما|مش) [أاب]+فهم|مش قادر[ةه]? [أا]فهم|لا [أا]ستطيع (?:[أا]ن [أا]فهم|فهم)`,
  String.raw`(?<!${letter}|(?:على|حسب|مثل|زي|بعد|هذا|هو) )م(?:ا ?)?فهمت(?!ه(?!${letter})| صح)`,
  String.raw`(?<!${letter})(?:تهت|توهت|تايه|تائه)`,
  String.raw`(?:مش|مو|ما|لم|لا) (?:راضي[ةه]? )?[يت]?(?:داخل|دخل|راكب|ركب)[ةهت]? (?:ف[يى] )?(?:دماغي|مخي|راسي|رأسي)|مدخلتش (?:دماغي|مخي)`,
  String.raw`لم (?:تصل(?:ني)?|تتضح(?: لي)?) (?:هذه )?الفكر[ةه]|الفكر[ةه] (?:لم تصل|ما وصلت|مش واصل|موصلتش)|(?:ما |م)وصلت(?:ني|لي|ش|نيش|ليش)? الفكر[ةه]`,
]
const lost = new RegExp(lostWords.join("|"), "i")

const missed = /"result":"(?:out_of_tries|asked_for_answer|with_misses)"/

const didntClick = `It didn't click for them. Don't explain it again and don't draw yet. Something underneath is usually missing: what a symbol or a word means, an earlier idea or step, why it happens, or when to use it. Pick the likeliest from the chat. Say in one short warm line that you'll find where it breaks, then ask about that piece with one ask_exercise, probe: true, that they can answer in under half a minute. If they already said which part, skip the check and teach that part. If this is the second time on the same idea, or they said it about the check you just gave, don't check again: teach that piece now, a different way from the last one, with one concrete case they can see or count, then one small card.`
const probeMissed = `That is likely the missing piece. Teach only that, from something they can see or count, in two or three short sentences, and check it with one small card, without probe. Once they get it, go back to the idea that didn't click and link the two.`
const probeHeld = `That piece holds. If you had just taught it, go back to the idea that didn't click and link the two. If it was the first check, ask one more with probe: true, on a different piece. If two have held, the idea needs another way in: a different kind of help from what they've had (a picture after words, one concrete case with small numbers after a picture, work_example after a rule), shorter than before. Then ask what they were stuck on again, in a new case.`
const exampleRead = `They read the whole solution. Now the same kind of problem with new numbers, through work_example with a blank on the one step that matters most. No new idea.`
const blanksRight = (chat: Told) => `They filled it in. Now one alone: the same kind of problem with different numbers and a different setting, no steps shown. Use ask_exercise, a numeric when the answer is a number. They can work it out ${chat.phone ? "on paper" : "on the pad"} first. That one earns the star.`
const blanksMissed = `Say in one line why that step goes the way it does. Then another of the same kind through work_example, new numbers, with the same step blank.`

function resultNote(chat: Told, text: string) {
  const result = /<exercise_result>\{.*\}<\/exercise_result>/.exec(text)?.[0]
  if (!result) return ""
  if (result.includes('"worked":"example"')) return exampleRead
  if (result.includes('"worked":"blanks"')) return missed.test(result) ? blanksMissed : blanksRight(chat)
  if (result.includes('"probe":true')) return missed.test(result) ? probeMissed : probeHeld
  if (chat.field === "languages") return ""
  if (/"result":"(out_of_tries|asked_for_answer)"/.test(result)) return "They missed this card. Before any new card, show the step they missed, in a scene set to their answer if the idea has a shape."
  if (result.includes('"matches_your_answer":false')) return "Their guess was off. If the idea has a shape, the scene that shows why comes next."
  return ""
}

const typedIn = (text: string) => text.replace(/<(\w+)>[\s\S]*?<\/\1>/g, "").trim()

const recallNote = `Before this lesson, check what stayed from the earlier ones. Ask about each concept in <recall>, in that order, one ask_exercise with recall: true a turn, before you plan or teach. Say in one short line that these come from earlier lessons, and name no concept and teach nothing before a question. Ask a case or numbers of your own, so they have to work it out rather than recognise it: a numeric or a build where the idea allows, a quiz only when it doesn't. Its skill is the concept word for word. Right: one plain sentence, then the next. Missed: show the step they missed in a few lines, with no second card on it, since it comes back another day. After the last one, start the lesson.`

const closingProblem = (chat: Told) => `The lesson's plan is complete, but don't wrap up yet. If you already gave the full problem and they're done with it, go straight to the wrap-up. If not, give one full problem that needs several of its ideas together, like the longest question an exam on this would ask, with numbers or a case they haven't seen. Write it in your text, not as a card, and don't say which ideas it needs. When it is worked out in steps (maths, physics, chemistry), ask them to ${chat.phone ? "work it on paper and send a photo of it" : "work it on the pad and press Check my work (in Arabic the button says تحقق من حلّي, so use those exact words)"}. Otherwise ask for the answer in their own words. Then end your turn. When they answer, find the first step that goes off and let them fix it. Once it is right, or they want to skip it, wrap up in the same turn.`

const backNote = `The learner is back after the break in <back_after> and has likely lost the thread. Before anything else, remind them in two or three plain sentences: what the lesson was working out, the picture behind the idea you were on, and what the last question was asking. If they just answered it, say what their answer means in that picture. Then take one small step, no new idea yet. If their message is about something else, or asks for a recap itself, answer that.`

function cardsNote(chat: Told, text: string) {
  if (text.includes('"plan_complete":true')) return `${closingProblem(chat)} After your wrap-up, call propose_cards with the 3 to 5 cards that matter most (fewer for a short lesson, a few more for a long one), then name the next lesson and call next_lesson.\n${cardRules}`
  if (text.includes("<recall>")) return recallNote
  if (text.includes("<past_lessons>")) return `<past_lessons> lists lessons the learner finished before Skyra had review cards, each with its id, its concepts and where they struggled. Write one short line, then call propose_cards once with 2 to 4 cards per lesson, each with lesson: set to its id.\n${cardRules}`
  if (text.includes("<review_card>")) return `The learner opened this chat beside a saved review card, and their message is about it. It is a narrow panel in the middle of a review, so keep it short. To teach the idea again, take a new way in (a scene when it has a shape), then check it with one exercise. When they ask for a better card, or the card is unclear or wrong, call rewrite_card.\n${cardWriting}`
  if (text.includes("<draft_card>")) return `The learner is adding a review card of their own and wants you to write it. Call rewrite_card once with one card on what they typed, in the language they typed it in, and write no text.\n${cardWriting}`
  return ""
}

function noteFor(chat: Told, text: string) {
  if (text.includes("<didnt_click>")) return didntClick
  const cards = cardsNote(chat, text)
  if (cards) return cards
  if (!chat.exam && lost.test(typedIn(text))) return didntClick
  return text.includes("<back_after>") ? backNote : resultNote(chat, text)
}

function withNote(chat: Told, content: string | object[]) {
  const note = typeof content === "string" ? noteFor(chat, content) : ""
  return note ? `${content}\n\n<teaching_note>${note}</teaching_note>` : content
}

export const withNotes = (chat: Told, content: string | object[]) => withLanguage(chat, withNote(chat, content))

export function photoNote({ language }: Told, text: string, working: boolean) {
  return [text, working ? workingPhoto : problemPhoto, language ? "" : unsetLanguage].filter(Boolean).join("\n\n")
}
