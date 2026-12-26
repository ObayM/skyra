import { tool, z } from "../vendor/agent.js"
import { builtCards, cardFields, cardsProblem } from "./cards.ts"
import { examTools, questionAt, type Exam } from "./exam.ts"
import { compileExercise, type Compiled } from "./exercise.ts"
import type { Bound } from "./wire.ts"
import { languageNames } from "./languages.ts"
import { compileScene } from "./scene.ts"
import { limnLines, type Field } from "./teacher.ts"
import type { Teaching } from "./teaching.ts"
import { compileWorked, type Blank } from "./worked.ts"

type Concept = { name: string; dropped?: boolean; earned?: boolean }
export type Plan = { title: string; concepts: Concept[] }

export type Taught = {
  id: unknown
  provider: string
  folder: string | null
  away?: boolean
  phone?: boolean
  field: Field | null
  plan: Plan | null
  exam: Exam | null
  review: "card" | "draft" | null
  bound: Bound | null
  following: Bound | null
  language: string
  wrote: boolean
  teaching: Teaching
  posed: boolean
  card: object | null
  padLines: number
  photo: boolean
  stopping: boolean
}

type Around = { out: (message: object) => void; log: (...parts: unknown[]) => void; keepNotes: ((notes: string) => string | null) | null }

export function planFrom(value: any): Plan | null {
  return value && typeof value.title === "string" && Array.isArray(value.concepts) ? { title: value.title, concepts: value.concepts } : null
}

export const refuse = (text: string) => ({ content: [{ type: "text" as const, text }], isError: true })
const conceptKey = (name: string) => name.trim().toLowerCase().replace(/\s+/g, " ")

function planProblem(plan: Plan | null, title: string, names: string[]) {
  if (!title.trim()) return "Give the lesson a short title."
  if (names.length < 3 || names.length > 12) return `A plan has 3 to 12 concepts. You gave ${names.length}.`
  if (names.some(name => !name.trim())) return "Every concept needs a name."
  const keys = names.map(conceptKey)
  const twice = names.find((_, i) => keys.indexOf(keys[i]) !== i)
  if (twice) return `"${twice.trim()}" is in the plan twice. Give each concept once.`
  const kept = plan?.concepts.filter(c => c.earned && !c.dropped && !keys.includes(conceptKey(c.name))).map(c => `"${c.name}"`) ?? []
  if (kept.length) return `The learner already earned ${kept.join(", ")}. Earned concepts stay in the plan, so keep ${kept.length === 1 ? "it" : "them"} in the list.`
  return null
}

function replan(plan: Plan | null, title: string, names: string[]): Plan {
  const old = plan?.concepts ?? []
  const keys = names.map(conceptKey)
  const known = old.map(c => conceptKey(c.name))
  return {
    title: title.trim(),
    concepts: [
      ...old.map(c => (keys.includes(conceptKey(c.name)) ? { name: c.name, ...(c.earned ? { earned: true } : {}) } : { name: c.name, dropped: true })),
      ...names.filter((_, i) => !known.includes(keys[i])).map(name => ({ name: name.trim().replace(/\s+/g, " ") })),
    ],
  }
}

const teachField = (chat: Taught, about: string) =>
  chat.exam ? {} : { teach: z.string().describe(`${about} Write it like your replies, in the lesson's language, with Markdown and $...$ math. Write it first and only here: text you write between tool calls never reaches the learner.`) }

const shownWhere = (chat: Taught) => (chat.wrote ? "Shown under your text." : "Shown.")
const shownPlan = (plan: Plan) => ({ title: plan.title, concepts: plan.concepts.map(({ name, dropped }) => (dropped ? { name, dropped } : { name })) })

export function lessonTools(chat: Taught, { out, log, keepNotes }: Around) {
  function turnOver(name: string) {
    log("turn over", chat.id, name)
    return refuse("The learner already has an exercise card from this turn. End your turn now.")
  }

  async function poseCard(name: string, teach: string | undefined, compiling: () => Promise<Compiled>, about: object = {}) {
    if (teach) chat.teaching.say(name, teach)
    const compiled = await compiling()
    if ("error" in compiled) {
      chat.teaching.miss()
      log("exercise refused", chat.id, compiled.error.replaceAll("\n", " / "))
      return refuse(compiled.error)
    }
    if (chat.stopping) return { content: [{ type: "text" as const, text: "The learner stopped the reply." }] }
    if (chat.exam) compiled.exercise.hints = []
    const card = { type: "exercise", chat: chat.id, exercise: compiled.exercise, ...(compiled.scene ? { scene: compiled.scene } : {}), ...about }
    if (chat.provider === "codex") chat.card = card
    else out(card)
    chat.posed = true
    return { content: [{ type: "text" as const, text: `${shownWhere(chat)} The learner sees it now, so don't send it again. Their answer comes back as your next message. End your turn here, one short line at most.` }] }
  }

  const notePlace = tool(
    "note_place",
    "Save where the lesson is, so the learner can pick up there next time. Call it when the lesson moves to a new topic, or to a new page once you have read it.",
    {
      page: z.number().int().positive().optional().describe("The page of the file the lesson is on, if you are teaching from one"),
      topic: z.string().describe("The concept being taught, in a few words and in the lesson's language, like \"Quantum numbers\", in plain text with no $...$. Never just the page number."),
    },
    async ({ page, topic }) => {
      out({ type: "place", chat: chat.id, ...(page ? { page } : {}), topic })
      return { content: [{ type: "text", text: "Saved." }] }
    },
  )
  const showScene = tool(
    "show_scene",
    "Show the learner one interactive Limn scene in the chat, right after what you have written so far. If the scene doesn't compile, you get the error back and the learner sees no scene, so fix it and call again.",
    {
      ...teachField(chat, "What the learner reads right above the scene: the teaching that leads to it, then one sentence on what to do and what to watch."),
      limn: z.string().describe("Limn source for exactly one scene block, like scene plane { ... } or scene flow { ... }. Before you send it, work out what it shows at the start, middle and end of each slider: every number and label must agree with your words, what you ask them to watch must be drawn and big enough to see, and nothing they are following may vanish between stops"),
      title: z.string().optional().describe("A short caption above the scene, in the language of your reply, in plain text with no $...$"),
    },
    async ({ limn, title, teach }: { limn: string; title?: string; teach?: string }) => {
      if (chat.posed) return turnOver("show_scene")
      if (teach) chat.teaching.say("show_scene", teach)
      const compiled = await compileScene(limn)
      if ("error" in compiled) {
        chat.teaching.miss()
        log("scene refused", chat.id, compiled.error.replaceAll("\n", " / "))
        return { content: [{ type: "text", text: compiled.error }], isError: true }
      }
      if (chat.stopping) return { content: [{ type: "text", text: "The learner stopped the reply." }] }
      out({ type: "scene", chat: chat.id, scene: compiled.scene, ...(title ? { title } : {}) })
      chat.teaching.done()
      chat.wrote = false
      return { content: [{ type: "text", text: "Shown." }] }
    },
  )
  const askExercise = tool(
    "ask_exercise",
    "Show the learner one exercise card in the chat. The app checks the answer itself. It returns at once, then end your turn: the result comes back as the next message. If it doesn't compile, you get the error and the learner sees no card.",
    {
      ...teachField(chat, "What the learner reads right above the card, all of it: the idea and every term, fact and list the card asks about, explained in full as if they have never seen them, in about 80 words. If that isn't enough, the card asks about too much, so split it. Start from what they could see happen and what makes it happen, down to the particles, forces or people doing it, then name the rule. A rule, or a word like stable or stronger, never stands without what it looks like. One new thing at a time: a new rule comes alone, and its formula, its opposite case or its next symbol waits for the next card. Every letter is tied to something in the picture before it enters a formula, and a letter that meant something else earlier ($N$ the pole, then $N$ turns) is said to have changed. The card alone teaches nothing. On a guess, only the situation, never the answer."),
      limn: z.string().describe("Limn source for exactly one quiz, numeric, match, order, sort, table, build, hotspot, mark, moves, place or reach block. The app shuffles a quiz's choices, so never name one by its place. A quiz's right choice never repeats a rule or phrase from teach: ask what happens in a new case, so matching words can't pass it. The new case uses only what they have seen: if it needs a shape, a side or a fact teach left out, show that first"),
      scene: z.string().optional().describe("Limn source for one scene shown above the exercise: what teach describes whenever it can be drawn (tubes, particles, a graph, a figure), without giving the answer away. The first time an idea that can be drawn comes up, draw it then, here or with show_scene, and don't wait for the learner to say they're lost. A hotspot, place or reach needs one"),
      guess: z.boolean().optional().describe("true for a guess before you explain. Mark the real answer with * as usual, and never put a reason or a calculation in a choice. The learner sees no right or wrong and earns no star"),
      ...(chat.exam
        ? {}
        : {
            recall: z.boolean().optional().describe("true for a question on a concept from <recall>, asked cold. Its skill is that concept word for word, and teach is empty or one short line that teaches nothing"),
            probe: z.boolean().optional().describe("true for a quick check on something the idea stands on, asked to find what's missing when it didn't click. One thing, answered in under half a minute, with no new idea in it. It earns no star, and teach is empty or one short warm line that doesn't give the answer away"),
          }),
      number: z.number().int().positive().optional().describe("Its place in a set of exercises, like 2 in 2 of 3"),
      total: z.number().int().positive().optional().describe("How many exercises the set has"),
    },
    async ({ limn, scene, guess, recall, probe, number, total, teach }: { limn: string; scene?: string; guess?: boolean; recall?: boolean; probe?: boolean; number?: number; total?: number; teach?: string }) => {
      if (chat.posed) return turnOver("ask_exercise")
      if (chat.exam && guess) return refuse("An exam has no guesses. Ask the question as a card without guess.")
      if (guess && recall) return refuse("A recall question is marked, so it can't be a guess. Send it without guess.")
      if (probe && (guess || recall)) return refuse("A quick check is its own kind of question. Send it with probe alone, without guess or recall.")
      if (!chat.exam && !recall && !probe && !teach?.trim()) return refuse("teach is empty, so the learner would see a bare card. Put the teaching this card checks in teach, then call ask_exercise again.")
      const counted = chat.exam ? questionAt(chat.exam) : number && total ? { number, total } : {}
      return poseCard("ask_exercise", teach, () => compileExercise(limn, !!guess, scene), { ...(guess ? { guess } : {}), ...(recall ? { recall } : {}), ...(probe ? { probe } : {}), ...counted })
    },
  )
  const workExample = tool(
    "work_example",
    "Show the learner a worked solution they walk through one line at a time, each line with its reason. It is how a new procedure starts (calculating, solving, balancing, proving). First the whole solution to read, with no blanks. Then the same kind of problem with new numbers and one step blank, two once that goes well. Then they do one alone with ask_exercise. It earns no star. It returns at once, then end your turn: the result comes back as the next message. If it doesn't compile, you get the error and the learner sees no card.",
    {
      ...teachField(chat, "What the learner reads right above the card, two or three short sentences: what this kind of problem looks like in real life and how to tell it is one, with any word or symbol they haven't met. Not the steps, the card has them. With a blank, one short line is enough."),
      limn: z.string().describe(`Limn source for exactly one worked block, 2 to 8 steps:
worked "Solve $2x + 3 = 11$." {
  step "2x + 3 = 11" { why: "What we have." }
  step "2x = \\new{8}" { why: "Take $3$ from both sides, so $2x$ is alone." }
  step "x = \\new{4}" { why: "Halve both sides." }
  > So $x = 4$. Put it back: $2 \\times 4 + 3 = 11$.
}
The title is the whole problem, in the lesson's language. A step is one line of maths in LaTeX with no $ around it and no words of the lesson in it, one move per step, the first being what the problem gives. \\new{...} colours what just changed. why: is the reason for that move in one short sentence: why it is allowed or what it is for, not what the line already shows. > lines are the closing line, shown at the end. No detail blocks`),
      skill: z.string().describe("The procedure in a few words, in the lesson's language, the plan's name for it word for word when it has one"),
      blanks: z
        .array(
          z.object({
            step: z.number().int().positive().describe("The step the learner fills in, counted from 1, never the first"),
            wrong: z.array(z.object({ line: z.string().describe("The wrong line, LaTeX with no $, written the way the right one is"), why: z.string().describe("One short sentence that points at the slip without giving the right line") })).describe("1 to 3 lines a learner really writes there by mistake"),
          }),
        )
        .optional()
        .describe("Leave it out for an example to read. With it, those steps are left blank and the learner picks each line from the right one and your wrong ones. Blank the step they most need to learn, the one that makes this procedure what it is, not the arithmetic. No earlier line, title or teach may give a blank away"),
      scene: z.string().optional().describe("Limn source for one scene shown above the solution, when the problem has a figure"),
    },
    async ({ limn, skill, blanks, scene, teach }: { limn: string; skill: string; blanks?: Blank[]; scene?: string; teach?: string }) => {
      if (chat.posed) return turnOver("work_example")
      if (!teach?.trim()) return refuse("teach is empty, so the learner would see a bare card. Say in teach what kind of problem this is, then call work_example again.")
      return poseCard("work_example", teach, () => compileWorked(limn, skill, blanks, scene))
    },
  )
  const markPad = tool(
    "mark_pad",
    "After the learner presses Check my work, point at the first line of their pad that goes wrong, before you explain it. Call it with no line when every line is right.",
    {
      line: z.number().int().optional().describe("The first wrong line, as numbered in grey on the pad. Leave it out when every line is right."),
    },
    async ({ line }) => {
      if (chat.posed) return turnOver("mark_pad")
      if (!chat.padLines) return refuse("There is no pad to mark. Only call mark_pad in your reply to Check my work.")
      if (line !== undefined && (line < 1 || line > chat.padLines))
        return refuse(`The pad has ${chat.padLines} lines. Give a line from 1 to ${chat.padLines}, or no line if every line is right.`)
      if (line && !chat.wrote) return refuse("Write your first sentence before you point at the line.")
      if (chat.stopping) return { content: [{ type: "text", text: "The learner stopped the reply." }] }
      out({ type: "pad", chat: chat.id, wrong: line ?? null })
      if (line) chat.wrote = false
      return { content: [{ type: "text", text: line ? `Line ${line} is marked on the pad, and the learner sees a pointer to it under your text.` : "Every line is marked right on the pad." }] }
    },
  )
  const markPhoto = tool(
    "mark_photo",
    "After the learner sends a photo of their own working, put a box around the first line that goes wrong, before you explain it. Call it with no box when every line is right.",
    {
      box: z.array(z.number().min(0).max(1)).length(4).optional().describe("[left, top, right, bottom] of that line, as shares of the photo's width and height from its top left corner. Leave it out when every line is right."),
    },
    async ({ box }) => {
      if (chat.posed) return turnOver("mark_photo")
      if (!chat.photo) return refuse("There is no photo to mark. Only call mark_photo in your reply to a photo of the learner's working.")
      if (box && (box[0]! >= box[2]! || box[1]! >= box[3]!)) return refuse("Give the box as [left, top, right, bottom], with left under right and top under bottom.")
      if (box && !chat.wrote) return refuse("Write your first sentence before you mark the photo.")
      if (chat.stopping) return { content: [{ type: "text", text: "The learner stopped the reply." }] }
      out({ type: "photo_mark", chat: chat.id, box: box ?? null })
      return { content: [{ type: "text", text: box ? "That line is boxed on the photo, and the learner sees it." : "The photo is marked right." }] }
    },
  )
  const remember = tool(
    "remember",
    "Replace your notes about this learner with a new version: a few short plain lines on what they know, what trips them up and how they like to learn. Send the whole notes, not just the change.",
    {
      notes: z.string().describe("The full new notes, plain text, under 1500 characters"),
    },
    async ({ notes }) => {
      if (!keepNotes) return refuse("Notes are not available in this chat.")
      const problem = keepNotes(notes)
      if (problem) return refuse(problem)
      log("remembered", chat.id, notes.trim().length, "chars")
      return { content: [{ type: "text", text: "Saved." }] }
    },
  )
  const setLanguage = tool(
    "set_language",
    "Switch this lesson to the language the learner asked to be taught in. Only when they ask, not because they wrote a word in it. Teach in it from then on.",
    {
      language: z.enum(["en", "ar"]).describe("en for English, ar for Arabic"),
    },
    async ({ language }) => {
      chat.language = language
      out({ type: "language", chat: chat.id, language })
      log("language", chat.id, language)
      return { content: [{ type: "text", text: `Switched. Teach in ${languageNames.of(language)} from now on.` }] }
    },
  )
  const planLesson = tool(
    "plan_lesson",
    "Plan a lesson you teach from the subject's files, after reading what it covers and before teaching it. The learner sees the concepts as an outline and as faint stars that light one by one. Call it again to add or drop concepts the learner hasn't earned yet.",
    {
      title: z.string().describe("The lesson's title, a few words in the lesson's language, in plain text with no $...$"),
      concepts: z.array(z.string()).describe("3 to 12 concepts in the order you will teach them, a few words each, in the lesson's language, in plain text with no $...$"),
    },
    async ({ title, concepts }) => {
      if (chat.posed) return turnOver("plan_lesson")
      const refused = planProblem(chat.plan, title, concepts)
      if (refused) return refuse(refused)
      if (chat.stopping) return { content: [{ type: "text", text: "The learner stopped the reply." }] }
      const first = !chat.plan
      const plan = (chat.plan = replan(chat.plan, title, concepts))
      chat.teaching.between(() => {
        if (first) chat.wrote = false
        out({ type: "planned", chat: chat.id, plan: shownPlan(plan) })
      })
      const done = plan.concepts.every(c => c.dropped || c.earned)
      return { content: [{ type: "text", text: done ? "Saved. Every concept in the plan is earned, so the lesson is done. Give one full problem that uses it, then wrap it up in a few lines, call propose_cards, name the next lesson and call next_lesson." : "Saved. The learner sees the outline. Teach the concepts in this order, starting now, and give each exercise on one of them its name word for word as skill." }] }
    },
  )
  const nextLesson = tool(
    "next_lesson",
    "After you wrap up a finished lesson, suggest the next one. The learner sees its title under your text with a Start button that opens it as a new chat. Call it last, it ends your turn.",
    {
      title: z.string().describe("The next lesson's title, a few words in the lesson's language, in plain text with no $...$"),
      ...(chat.bound ? { following: z.boolean().optional().describe("true to offer the course's next lesson named in your instructions") } : {}),
    },
    async ({ title, following: offered }: { title: string; following?: boolean }) => {
      if (chat.posed) return turnOver("next_lesson")
      if (!chat.plan) return refuse("This chat has no lesson plan, so there is no next lesson to start. Suggest what to learn next in words.")
      if (!title.trim()) return refuse("Give the next lesson a short title.")
      if (chat.stopping) return { content: [{ type: "text", text: "The learner stopped the reply." }] }
      const following = offered ? chat.following : null
      out({ type: "next", chat: chat.id, title: following?.title ?? title.trim(), ...(following ? { mathly: following } : {}) })
      chat.posed = true
      return { content: [{ type: "text", text: `${shownWhere(chat)} Your turn is over: write nothing more.` }] }
    },
  )
  const proposeCards = tool(
    "propose_cards",
    "Offer the learner review cards on what this chat taught, when a lesson's plan is complete or when they ask. Saved cards come back on a spaced schedule for months, Anki style: they answer in their head, flip it and say whether they knew it. One idea per card, a short question that stands alone and a shorter answer, asking why or how rather than yes or no. The learner sees them under your text, keeps the ones they want and saves them. To change them, call it again with the whole new set.",
    {
      cards: z
        .array(
          z.object({
            ...cardFields,
            lesson: z.string().optional().describe("Only for cards on past lessons: the id of the lesson it comes from, as given in <past_lessons>"),
          }),
        )
        .describe("1 to 24 cards"),
    },
    async ({ cards }) => {
      if (chat.posed) return turnOver("propose_cards")
      const refused = cardsProblem(cards, 24)
      if (refused) return refuse(refused)
      const built = await builtCards(cards)
      if ("error" in built) return refuse(built.error)
      if (chat.stopping) return { content: [{ type: "text", text: "The learner stopped the reply." }] }
      out({ type: "cards", chat: chat.id, cards: built.cards })
      chat.wrote = false
      log("cards", chat.id, cards.length)
      return { content: [{ type: "text", text: `${shownWhere(chat)} The learner keeps the ones they want and saves them. Don't repeat the cards in your text.` }] }
    },
  )
  const rewriteCard = tool(
    "rewrite_card",
    chat.review === "draft"
      ? "Give the learner the review card they asked for. It fills the card's fields in the editor, where they can still change it before saving."
      : "Offer a better version of the review card this chat is about, or 2 or 3 cards when it holds more than one idea. The learner sees it beside the old one and picks. The first card replaces the old one and keeps its schedule. Send the whole card, with everything it should still have.",
    { cards: z.array(z.object(cardFields)).describe(chat.review === "draft" ? "One card" : "1 to 3 cards") },
    async ({ cards }) => {
      if (chat.posed) return turnOver("rewrite_card")
      const refused = cardsProblem(cards, chat.review === "draft" ? 1 : 3)
      if (refused) return refuse(refused)
      const built = await builtCards(cards)
      if ("error" in built) return refuse(built.error)
      if (chat.stopping) return { content: [{ type: "text", text: "The learner stopped the reply." }] }
      out({ type: "rewrite", chat: chat.id, cards: built.cards })
      chat.wrote = false
      log("rewrite", chat.id, cards.length)
      return { content: [{ type: "text", text: `${shownWhere(chat)} The learner picks whether to use it. Don't repeat the card in your text.` }] }
    },
  )
  const lines = tool(
    "limn_lines",
    "Get the Limn lines for scenes or exercise kinds your instructions only name in their list of more Limn. Call it before you write one of them.",
    {
      names: z.array(z.string()).describe("Names from that list, like [\"timeline\"] or [\"3d\", \"mark\"]"),
    },
    async ({ names }) => {
      const found = limnLines(names, chat.field ?? "other", !!chat.folder)
      log("limn lines", chat.id, names.join(", "))
      return "error" in found ? refuse(found.error) : { content: [{ type: "text", text: found.text }] }
    },
  )
  if (chat.review) return [showScene, askExercise, workExample, remember, setLanguage, lines, rewriteCard]
  return [
    notePlace,
    showScene,
    askExercise,
    ...(chat.exam ? [] : [workExample]),
    markPad,
    markPhoto,
    remember,
    setLanguage,
    lines,
    ...(chat.exam ? [] : [proposeCards]),
    ...(chat.exam ? examTools(chat, chat.exam, out) : chat.folder || chat.away || chat.bound ? [planLesson, nextLesson] : []),
  ]
}
