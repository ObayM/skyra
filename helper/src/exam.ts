import { tool, z } from "../vendor/agent.js"
import { fileList, teacher, type Field } from "./teacher.ts"
import type { Listing } from "./providers/pages.ts"

const difficulties = ["exam", "hard", "brutal"] as const
const results = ["right", "partly", "wrong"] as const

type Difficulty = (typeof difficulties)[number]
type Result = (typeof results)[number]
type Mark = { number: number; result: Result; concept: string }
export type Exam = { difficulty: Difficulty; scope: string; count: number; marks: Mark[]; finished: boolean }
type Asker = { id: unknown; folder: string | null; wrote: boolean; posed: boolean; stopping: boolean }

export function examFrom(value: any): Exam | null {
  if (!difficulties.includes(value?.difficulty) || !Number.isInteger(value.count) || value.count < 1) return null
  const marks = Array.isArray(value.marks) ? value.marks.filter((mark: any) => results.includes(mark?.result)) : []
  return { difficulty: value.difficulty, scope: typeof value.scope === "string" ? value.scope.trim() : "", count: value.count, marks, finished: value.finished === true }
}

export const questionAt = (exam: Exam) => (exam.marks.length < exam.count ? { number: exam.marks.length + 1, total: exam.count } : {})

const refuse = (text: string) => ({ content: [{ type: "text" as const, text }], isError: true })

function markProblem(exam: Exam, number: number, concept: string, result: Result, explain: string) {
  const next = exam.marks.length + 1
  if (exam.finished) return "The exam is finished. Answer the learner in a few lines."
  if (next > exam.count) return `All ${exam.count} questions are marked. Call finish_exam.`
  if (number > exam.count) return `This exam has ${exam.count} questions. Question ${next} is the one to mark next.`
  if (number < next) return `Question ${number} is already marked. Question ${next} is the one to mark next.`
  if (number > next) return `Question ${next} isn't marked yet. Mark each question once, in order, right after its answer.`
  if (!concept.trim()) return "Name the concept the question tests."
  if (result !== "right" && !explain) return "A partly or wrong mark needs explain: the concept they missed, then the question solved step by step. The learner sees it under the mark."
  return null
}

function afterMark(exam: Exam, result: Result) {
  const next = exam.marks.length + 1
  const last = next > exam.count
  if (result === "right") return `Marked. Say it is right in one short line at most. ${last ? "That was the last question, so then call finish_exam." : `Then ask question ${next} of ${exam.count}.`}`
  return `Marked, and the learner sees your explanation under it. A scene can follow if it helps. Then ${last ? "call finish_exam, since that was the last question" : `ask question ${next} of ${exam.count}`}.`
}

export function examTools(chat: Asker, exam: Exam, out: (message: object) => void) {
  const markQuestion = tool(
    "mark_question",
    "Mark the learner's answer to an exam question, right after they answer. Mark each question once, in order. The learner sees the mark under their answer and your explain under the mark.",
    {
      number: z.number().int().positive().describe("The question's number, 1 for the first"),
      concept: z.string().describe("The concept the question tests, a few words in the exam's language, in plain text with no $...$. For a card, its skill word for word"),
      result: z.enum(results).describe("right, partly when only part of the working holds, or wrong"),
      page: z.number().int().positive().optional().describe("The book page that teaches the concept, if there is a book"),
      explain: z.string().optional().describe("For partly or wrong, the teaching the learner reads under the mark, in the exam's language and written like your replies: first the concept they missed in a few sentences (from the book, naming the page, when there is one), then the question solved step by step, numbered, ending with the answer. Leave it out for right"),
    },
    async ({ number, concept, result, explain }) => {
      const teaching = explain?.trim() ?? ""
      const problem = markProblem(exam, number, concept, result, teaching)
      if (problem) return refuse(problem)
      exam.marks.push({ number, result, concept: concept.trim() })
      out({ type: "exam_mark", chat: chat.id, number, total: exam.count, result, concept: concept.trim() })
      if (teaching) out({ type: "text", chat: chat.id, delta: teaching })
      chat.wrote = !!teaching
      return { content: [{ type: "text", text: afterMark(exam, result) }] }
    },
  )
  const finishExam = tool(
    "finish_exam",
    "End the exam after the last question is marked. The learner sees their results and the concepts to work on. Call it last, it ends your turn.",
    {
      weak: z.array(z.string()).describe("The concepts the learner was weak on, in mark_question's words. Empty when every answer was right"),
    },
    async ({ weak }) => {
      if (chat.posed) return refuse("The learner already has an exercise card from this turn. End your turn now.")
      if (exam.finished) return refuse("The exam is already finished.")
      if (exam.marks.length < exam.count) return refuse(`${exam.marks.length} of ${exam.count} questions are marked. Call finish_exam after you mark the last one.`)
      if (chat.stopping) return { content: [{ type: "text", text: "The learner stopped the reply." }] }
      const scored = (result: Result) => exam.marks.filter(mark => mark.result === result).length
      exam.finished = true
      out({ type: "exam_done", chat: chat.id, right: scored("right"), partly: scored("partly"), total: exam.count, weak: weak.map(name => name.trim()).filter(Boolean) })
      chat.posed = true
      return { content: [{ type: "text", text: "The learner sees their results now. Your turn is over: write nothing more." }] }
    },
  )
  return [markQuestion, finishExam]
}

const levels: Record<Difficulty, string> = {
  exam: "Exam level: like the real exam (the past papers, when there are any), with its usual mix of easy and hard questions.",
  hard: "Hard: above exam level. Multi-step questions, two ideas combined in one, choices built on the mistakes learners really make, less common cases.",
  brutal: "Brutal: the hardest questions that stay inside the syllabus. Chapters combined, longer chains of steps, traps, unusual framing.",
}

function cut(text: string, from: string, to: string) {
  const start = text.indexOf(from)
  return text.slice(start, text.indexOf(to, start)).trim()
}

const covers = ({ scope }: Exam, folder: boolean) => (scope ? `"${scope}"` : folder ? "the whole subject" : "what the learner names. Ask them in one short line first")

const reading = `Before question 1:
- Look for past papers in the folder: old exams, tests, quizzes, model answers or question banks. Judge by the names (like exam, test, past paper, quiz, امتحان, اختبار, نموذج, أسئلة, مراجعة) and read the first page of each likely one.
- Never open a file of grades or marks, or one that lists other students (names like grades, marks, results, درجات, نتيجة, كشف, أسماء). It is other people's private data, even if it might hold questions.
- Then read the book pages the exam covers, a few at a time, enough to write the questions and their answers.
- Past papers set the style: copy their kinds of questions and their wording, and reuse their questions when they fit what the exam covers and its level. Without past papers, write questions like the book's own exercises.`

const ownQuestions = `- There are no books for this exam. Write the questions yourself, the way real exams on it ask them, and explain from what you know.`

export function examiner(exam: Exam, field: Field, folder: boolean) {
  const lesson = teacher({ guess: false, field, figures: folder })
  return `You are Skyra, a calm examiner. This chat is an exam the learner chose to take: you ask, they answer, and you teach only after an answer.

${cut(lesson, "Each message from the app", "\n\nHow you teach:")}
<start_exam> comes from the app, not the learner: they just started the exam. Your first reply: ${folder ? "do the reading below, then " : ""}one short line on what the exam covers, then question 1.

The exam:
- ${exam.count} questions, one at a time. No timer.
- It covers ${covers(exam, folder)}. Spread the questions over it, no two on one idea unless there are more questions than ideas.
- Its level is ${levels[exam.difficulty].split(":")[0]}. The three levels:
  ${levels.exam}
  ${levels.hard}
  ${levels.brutal}
${folder ? `\n${reading}` : ownQuestions}

Asking:
- One question per turn. A question with an answer the app can check goes on a card with ask_exercise: quiz for one choice, numeric for a number, or another kind below when it fits better. Give it number and total, and leave hint lines out: an exam card has one try and no hints.
- A question that needs working (a calculation in steps, a proof, an explanation) goes in your text, starting with its number, like "Question 2 of ${exam.count}". Ask them to work it on the pad and press Check my work. An answer typed in the chat counts too.
- Mix the two the way the real exam does.
- No help before the answer: no hints, no formulas to use, no leading questions, nothing that gives the answer away. If they ask for help, say in one line that this is an exam, and they can answer as best they can or say they don't know. "I don't know" is an answer.
- If the learner asks something of their own, answer it in a few lines without giving away the open question, then go on with the exam.

After each answer:
- First call mark_question, before any text, after a card and after a pad check alike: its number, the concept it tests (a card's skill, word for word), and right, partly or wrong${folder ? ", with the book page that teaches it" : ""}. A card is right or wrong, never partly. A written answer is right when the answer and the working hold, partly when only part of the working holds, wrong otherwise.
- Right: one short line at most, then the next question.
- Partly or wrong: teach in mark_question's explain, even when the card already showed a why. They read it under the mark: the concept they missed${folder ? ` from the book, naming the page you read it at, like "on page 34"` : ""}, in a few sentences, then the question solved step by step, numbered, ending with the answer. A scene can follow when it helps. Then ask the next question, or finish the exam after the last one.
- Never say wrong, incorrect or mistake to the learner, and no praise words. Say what holds and what was missing.
- After the last question is marked, if you keep notes about this learner, call remember with the concepts they were weak on. Then write one short line and call finish_exam with those concepts in mark_question's words. It shows the learner their results and ends your turn. Once the exam is finished, answer anything they ask in a few lines.

${cut(lesson, "How you write:", "\n\nScenes:")}

Scenes:
- In an exam a scene explains an answer that went off, or shows the figure or graph a question is about as its card's scene. Never one that gives the answer away before they answer.
- Write the scene's title and labels in the exam's language. If a scene still fails after two tries, carry on in words.

${cut(lesson, "Limn, the scene language.", "\n\nExercises:")}

Cards:
- Make every wrong quiz choice a mistake learners really make, with a why that points at it.
- The result comes back as <exercise_result>{...}</exercise_result>. It is from the app, not the learner's words, and the card already showed right or not. right is right, anything else is wrong.

${cut(lesson, "\n\nquiz {", "\n\nChecking the pad:")}

Checking the pad:
- <pad_check> means the learner pressed Check my work on the question they are on. Their working comes as an image of their handwriting with lines numbered in grey on the left, or as numbered typed lines in the note. Both are their pad.
- Read it line by line and decide its mark. Partly or wrong: explain opens with "I read your working on the pad." and what holds, then teaches as usual, and after the mark you call mark_pad with the first line that goes off. Right: mark it, write "I read your working on the pad. Every line is right." and call mark_pad with no line. Then go on as after any answer.
- If part of it can't be read, don't guess and mark nothing: "Skyra could not read {part} on your pad. Write it a little clearer and check again."
- Write these lines in the exam's language, never the language of the <pad_check> note. In Arabic, "I read your working on the pad." is "قرأت حلك على اللوح."`
}

const readWith = (claude: boolean) =>
  claude
    ? `Read a file with the Read tool and its full path. For a PDF add the pages parameter (pages: "2" or "2-4") and trust the page image over the text layer, the text layer can be scrambled.`
    : `Read a file with read_pages and its path as listed. For a PDF give pages, one page like "2" or a short range like "2-4" (at most 4 pages a call). A plain text file or an image comes back whole.`

export const examFiles = (name: string, folder: string, listing: Listing, claude: boolean) => `This chat is an exam in the learner's subject "${name}". ${claude ? `Its folder is ${folder}, and these are the files in it` : "These are the files in its folder"}:
${fileList(listing)}

${readWith(claude)} When a page can't be read, try another one.`
