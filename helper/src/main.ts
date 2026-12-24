import { existsSync, readFileSync } from "node:fs"
import { homedir, tmpdir } from "node:os"
import { basename, join } from "node:path"
import { query, getSessionInfo, createSdkMcpServer, tool, z, USAGE_LIMIT_ERROR_PREFIXES } from "../vendor/agent.js"
import { teacher, subjectContext, memoryContext, mathlyLines, mathlyContext, fields, fieldOf, fieldIn, limnLines, cardRules, cardWriting, problemPhoto, unsetLanguage, workingPhoto, type Field } from "./teacher.ts"
import { readNotes, writeNotes } from "./memory.ts"
import { Teaching } from "./teaching.ts"
import { compileScene } from "./scene.ts"
import { builtCards, cardFields, cardsProblem } from "./cards.ts"
import { compileExercise } from "./exercise.ts"
import { examFiles, examFrom, examiner, examTools, questionAt, type Exam } from "./exam.ts"
import { Phones, type News } from "./phones.ts"
import { Mathly, MathlyError, boundFrom, slidesFrom, type Bound } from "./mathly.ts"
import { syllabusPrompt, syllabusRule, syllabusTool, type Lesson } from "./syllabus.ts"
import { findFilesTool, folderFiles, readPagesTool, type Listing } from "./providers/pages.ts"
import { cropFigureTool } from "./providers/figure.ts"
import { apiData } from "./data.ts"
import { keepService } from "./service.ts"
import { ApiSession, apiStatus, readApiConfig } from "./providers/api.ts"
import type { AgySession } from "./providers/agy.ts"
import type { CodexSession } from "./providers/codex.ts"
import { findDesktopClaude, searchPath, spot, type Found } from "./providers/find.ts"
import { newerThan } from "./providers/claude.ts"
import type { McpHttp } from "./providers/mcp-http.ts"
import type { Block, Model } from "./providers/types.ts"
import type { Photo } from "./wire.ts"

type Kind = "no_claude" | "no_codex" | "no_agy" | "signed_out" | "limit" | "offline" | "folder_gone" | "unknown"

type Id = "claude" | "codex" | "agy" | "api"
type AgentId = "codex" | "agy"
type State = { id: Id; path: string | null; version: string | null; signedIn: boolean; problem?: string }

type Inbox = ReturnType<typeof createInbox>

type Concept = { name: string; dropped?: boolean; earned?: boolean }
type Plan = { title: string; concepts: Concept[] }

type Chat = {
  id: unknown
  provider: Id
  cwd: string
  model: string
  effort: string | null
  session: string
  folder: string | null
  name: string
  field: Field | null
  memory: string | null
  plan: Plan | null
  exam: Exam | null
  review: "card" | "draft" | null
  mathly: boolean
  bound: Bound | null
  following: Bound | null
  language: string
  notation: string
  guess: boolean
  pronouns: keyof typeof addressing
  wrote: boolean
  teaching: Teaching
  posed: boolean
  card: object | null
  padLines: number
  photo: boolean
  inbox: Inbox
  query: ReturnType<typeof query> | null
  steers: Map<string, string>
  held: object | null
  busy: boolean
  stopping: boolean
  closed: boolean
  dead: boolean
  apiError: string | null
  errorText: string
  resetsAt: string | null
  lostConnection: boolean
  agent: CodexSession | AgySession | ApiSession | null
  closeTools: (() => void) | null
  waiting: object[]
  setup: Promise<void> | null
}

const out = (msg: object) => process.stdout.write(JSON.stringify(msg) + "\n")
const log = (...parts: unknown[]) => console.error("[helper]", ...parts)
const chats = new Map<unknown, Chat>()
const absent = new Map<unknown, Kind>()

function findClaude() {
  const name = process.platform === "win32" ? "claude.exe" : "claude"
  const local = [process.env.HOME, homedir()].map(home => home && join(home, ".local/bin", name)).find(path => path && existsSync(path))
  return Bun.which("claude", { PATH: searchPath() }) ?? local ?? findDesktopClaude()
}

async function run(cmd: string[], timeout = 15_000, env?: Record<string, string | undefined>) {
  try {
    const proc = Bun.spawn(cmd, { stdin: "ignore", stdout: "pipe", stderr: "ignore", timeout, env, windowsHide: true })
    const [text, code] = await Promise.all([new Response(proc.stdout).text(), proc.exited])
    return { text, code }
  } catch (error) {
    log("spawn failed", cmd.join(" "), error)
    return { text: "", code: -1 }
  }
}

async function claudeVersion(claude: string) {
  const { text, code } = await run([claude, "--version"])
  return code === 0 ? text.trim().split(/\s+/)[0] || null : null
}

const newerModel = (alias: string) => newerThan(states.get("claude")?.version, alias)

async function isSignedIn(claude: string) {
  const { text, code } = await run([claude, "auth", "status", "--json"])
  try {
    return code === 0 && JSON.parse(text).loggedIn === true
  } catch {
    return false
  }
}

function createInbox() {
  const queue: object[] = []
  let wake: (() => void) | null = null
  let held = true
  let ended = false
  return {
    push(content: string | object[], extra?: object) {
      queue.push({ type: "user", message: { role: "user", content }, parent_tool_use_id: null, ...extra })
      wake?.()
    },
    release() {
      held = false
      wake?.()
    },
    unsend() {
      return queue.splice(0).length > 0
    },
    end() {
      ended = true
      wake?.()
    },
    async *[Symbol.asyncIterator]() {
      while (true) {
        while (!held && queue.length) yield queue.shift()!
        if (ended) return
        await new Promise<void>(resolve => (wake = resolve))
        wake = null
      }
    },
  }
}

function classify(text: string, apiError?: string | null): Kind {
  if (apiError === "authentication_failed" || /not logged in|\/login|invalid api key|oauth token/i.test(text)) return "signed_out"
  if (apiError === "rate_limit" || apiError === "billing_error" || USAGE_LIMIT_ERROR_PREFIXES.some(p => text.includes(p))) return "limit"
  if (/connection error|connection refused|ENOTFOUND|ECONNREFUSED|ECONNRESET|ETIMEDOUT|EAI_AGAIN|fetch failed|socket hang up|unable to connect/i.test(text)) return "offline"
  return "unknown"
}

function report(chat: unknown, kind: Kind, message: string, resetsAt?: string | null) {
  out({ type: "error", ...(chat === undefined ? {} : { chat }), kind, message, ...(resetsAt ? { resetsAt } : {}) })
}

function resetTurn(chat: Chat) {
  chat.busy = chat.stopping = chat.wrote = chat.posed = false
  chat.teaching.done()
  chat.steers.clear()
  chat.held = null
  chat.padLines = 0
  chat.photo = false
  chat.apiError = chat.resetsAt = null
  chat.errorText = ""
  chat.lostConnection = false
}

function isoFromSeconds(seconds?: number) {
  return seconds && Number.isFinite(seconds) ? new Date(seconds * 1000).toISOString() : null
}

function onRateLimit(chat: Chat, info: any) {
  const overage = info.overageStatus === "allowed" || info.overageStatus === "allowed_warning" || info.isUsingOverage || info.overageInUse
  if (info.status === "rejected" && !overage) chat.resetsAt = isoFromSeconds(info.resetsAt) ?? chat.resetsAt
}

function onAssistantError(chat: Chat, m: any) {
  chat.apiError = m.error
  chat.errorText = (m.message?.content ?? []).filter((b: any) => b.type === "text").map((b: any) => b.text).join(" ")
}

function finish(chat: Chat, m: any) {
  const failed = chat.held !== m && !chat.stopping && (m.is_error || m.subtype !== "success")
  if (failed) {
    const text = [...new Set([chat.errorText, m.result, ...(m.errors ?? [])].filter(Boolean))].join(" | ")
    let kind = classify(text, chat.apiError)
    if (kind === "unknown" && chat.lostConnection) kind = "offline"
    if (kind === "unknown" && chat.resetsAt) kind = "limit"
    report(chat.id, kind, text || m.subtype, kind === "limit" ? chat.resetsAt : null)
  }
  chat.session = m.session_id || chat.session
  if (chat.steers.size && !chat.stopping) {
    log("turn held for a steer", chat.id, `$${m.total_cost_usd?.toFixed(4)}`)
    chat.held = m
    return
  }
  const u = m.usage ?? {}
  log("turn", chat.id, `$${m.total_cost_usd?.toFixed(4)}`, `${m.duration_ms}ms`, `in ${u.input_tokens} cache read ${u.cache_read_input_tokens} write ${u.cache_creation_input_tokens} out ${u.output_tokens}`)
  resetTurn(chat)
  out({ type: "done", chat: chat.id, session: chat.session })
}

const shows = ["mcp__skyra__show_scene", "mcp__skyra__ask_exercise"]
const allowed = ["mcp__skyra__read_pages", "mcp__skyra__find_files", "mcp__skyra__note_place", "mcp__skyra__mark_pad", "mcp__skyra__mark_photo", "mcp__skyra__remember", "mcp__skyra__set_language", "mcp__skyra__plan_lesson", "mcp__skyra__next_lesson", "mcp__skyra__crop_figure", "mcp__skyra__limn_lines", "mcp__skyra__find_mathly", "mcp__skyra__read_mathly", "mcp__skyra__mark_question", "mcp__skyra__finish_exam", "mcp__skyra__propose_cards", "mcp__skyra__rewrite_card", ...shows]

function handle(chat: Chat, m: any) {
  if (m.type === "stream_event") {
    const e = m.event
    if (chat.stopping || chat.posed || m.parent_tool_use_id !== null) return
    if (e.type === "content_block_start" && e.content_block.type === "text" && chat.wrote)
      out({ type: "text", chat: chat.id, delta: "\n\n" })
    if (e.type === "content_block_start" && e.content_block.type === "tool_use" && shows.includes(e.content_block.name)) {
      out({ type: "drawing", chat: chat.id })
      chat.teaching.begin(e.content_block.name.replace("mcp__skyra__", ""))
    }
    if (e.type === "content_block_delta" && e.delta.type === "input_json_delta") chat.teaching.stream(e.delta.partial_json)
    if (e.type === "content_block_delta" && e.delta.type === "text_delta") {
      chat.wrote = true
      out({ type: "text", chat: chat.id, delta: e.delta.text })
    }
  } else if (m.type === "system" && m.subtype === "init") {
    chat.session = m.session_id
    log("init", chat.id, JSON.stringify({ model: m.model, effort: m.effort, tools: m.tools, mcp: m.mcp_servers }))
  } else if (m.type === "system" && m.subtype === "api_retry") {
    log("retry", chat.id, m.attempt, m.error_status, m.error)
    if (m.error_status === null && !chat.lostConnection && chat.busy) {
      chat.lostConnection = true
      report(chat.id, "offline", String(m.error ?? "connection lost"))
      stop(chat)
    }
  } else if (m.type === "rate_limit_event") {
    onRateLimit(chat, m.rate_limit_info ?? {})
  } else if (m.type === "assistant" && m.error) {
    onAssistantError(chat, m)
  } else if (m.type === "auth_status" && m.error) {
    chat.apiError = "authentication_failed"
    chat.errorText = m.error
  } else if (m.type === "command_lifecycle") {
    onLifecycle(chat, m)
  } else if (m.type === "result") {
    finish(chat, m)
  }
}

function onLifecycle(chat: Chat, m: any) {
  const id = chat.steers.get(m.command_uuid)
  if (id === undefined) return
  if (m.state === "started") {
    chat.steers.delete(m.command_uuid)
    chat.wrote = chat.posed = false
    chat.held = null
    out({ type: "steered", chat: chat.id, id })
  } else if (m.state === "cancelled" || m.state === "completed") {
    chat.steers.delete(m.command_uuid)
    if (!chat.steers.size && chat.held) finish(chat, chat.held)
  }
}

function onQueryEnded(chat: Chat, error?: unknown) {
  chat.dead = true
  const text = String((error as Error)?.message ?? error ?? "claude exited")
  log("query ended", chat.id, text)
  report(chat.id, classify(`${chat.errorText} ${text}`, chat.apiError), text)
  if (chat.busy) out({ type: "done", chat: chat.id, session: chat.session })
  resetTurn(chat)
}

async function pump(chat: Chat, q: ReturnType<typeof query>) {
  try {
    for await (const m of q) handle(chat, m)
    if (chat.query === q && !chat.closed) onQueryEnded(chat)
  } catch (error) {
    if (chat.query === q && !chat.closed) onQueryEnded(chat, error)
  }
}

async function permit(chat: Chat, name: string, input: Record<string, unknown>) {
  if (allowed.includes(name)) return { behavior: "allow" as const, updatedInput: input }
  log("denied", chat.id, name, JSON.stringify(input).slice(0, 200))
  return { behavior: "deny" as const, message: "Only Skyra's own tools work here." }
}

const refuse = (text: string) => ({ content: [{ type: "text" as const, text }], isError: true })
function turnOver(chat: Chat, name: string) {
  log("turn over", chat.id, name)
  return refuse("The learner already has an exercise card from this turn. End your turn now.")
}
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

function tell(chat: Chat, text: string, first: boolean) {
  if (chat.stopping) return
  out({ type: "text", chat: chat.id, delta: first && chat.wrote ? `\n\n${text}` : text })
  chat.wrote = true
}

const teachField = (chat: Chat, about: string) =>
  chat.exam ? {} : { teach: z.string().describe(`${about} Write it like your replies, in the lesson's language, with Markdown and $...$ math. Write it first and only here: text you write between tool calls never reaches the learner.`) }

const shownWhere = (chat: Chat) => (chat.wrote ? "Shown under your text." : "Shown.")
const shownPlan = (plan: Plan) => ({ title: plan.title, concepts: plan.concepts.map(({ name, dropped }) => (dropped ? { name, dropped } : { name })) })

function skyraTools(chat: Chat) {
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
      limn: z.string().describe("Limn source for exactly one scene block, like scene plane { ... } or scene flow { ... }"),
      title: z.string().optional().describe("A short caption above the scene, in the language of your reply, in plain text with no $...$"),
    },
    async ({ limn, title, teach }: { limn: string; title?: string; teach?: string }) => {
      if (chat.posed) return turnOver(chat, "show_scene")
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
      ...teachField(chat, "What the learner reads right above the card, all of it: the idea and every term, fact and list the card asks about, explained in full as if they have never seen them. The card alone teaches nothing. On a guess, only the situation, never the answer."),
      limn: z.string().describe("Limn source for exactly one quiz, numeric, match, order, sort, table, build, hotspot, mark, moves, place or reach block"),
      scene: z.string().optional().describe("Limn source for one scene shown above the exercise, like a figure or graph it asks about. A hotspot, place or reach needs one"),
      guess: z.boolean().optional().describe("true for a guess before you explain. Mark the real answer with * as usual. The learner sees no right or wrong and earns no star"),
      number: z.number().int().positive().optional().describe("Its place in a set of exercises, like 2 in 2 of 3"),
      total: z.number().int().positive().optional().describe("How many exercises the set has"),
    },
    async ({ limn, scene, guess, number, total, teach }: { limn: string; scene?: string; guess?: boolean; number?: number; total?: number; teach?: string }) => {
      if (chat.posed) return turnOver(chat, "ask_exercise")
      if (chat.exam && guess) return refuse("An exam has no guesses. Ask the question as a card without guess.")
      if (!chat.exam && !teach?.trim()) return refuse("teach is empty, so the learner would see a bare card. Put the teaching this card checks in teach, then call ask_exercise again.")
      if (teach) chat.teaching.say("ask_exercise", teach)
      const compiled = await compileExercise(limn, !!guess, scene)
      if ("error" in compiled) {
        chat.teaching.miss()
        log("exercise refused", chat.id, compiled.error.replaceAll("\n", " / "))
        return { content: [{ type: "text", text: compiled.error }], isError: true }
      }
      if (chat.stopping) return { content: [{ type: "text", text: "The learner stopped the reply." }] }
      if (chat.exam) compiled.exercise.hints = []
      const counted = chat.exam ? questionAt(chat.exam) : number && total ? { number, total } : {}
      const card = { type: "exercise", chat: chat.id, exercise: compiled.exercise, ...(compiled.scene ? { scene: compiled.scene } : {}), ...(guess ? { guess } : {}), ...counted }
      if (chat.provider === "codex") chat.card = card
      else out(card)
      chat.posed = true
      return { content: [{ type: "text", text: `${shownWhere(chat)} The learner sees it now, so don't send it again. Their answer comes back as your next message. End your turn here, one short line at most.` }] }
    },
  )
  const markPad = tool(
    "mark_pad",
    "After the learner presses Check my work, point at the first line of their pad that goes wrong, before you explain it. Call it with no line when every line is right.",
    {
      line: z.number().int().optional().describe("The first wrong line, as numbered in grey on the pad. Leave it out when every line is right."),
    },
    async ({ line }) => {
      if (chat.posed) return turnOver(chat, "mark_pad")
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
      if (chat.posed) return turnOver(chat, "mark_photo")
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
      if (!chat.memory) return refuse("Notes are not available in this chat.")
      const problem = writeNotes(chat.memory, notes)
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
      if (chat.posed) return turnOver(chat, "plan_lesson")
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
      return { content: [{ type: "text", text: done ? "Saved. Every concept in the plan is earned, so the lesson is done. Wrap it up in a few lines, call propose_cards, then name the next lesson and call next_lesson." : "Saved. The learner sees the outline. Teach the concepts in this order, starting now, and give each exercise on one of them its name word for word as skill." }] }
    },
  )
  const nextLesson = tool(
    "next_lesson",
    "After you wrap up a finished lesson, suggest the next one. The learner sees its title under your text with a Start button that opens it as a new chat. Call it last, it ends your turn.",
    {
      title: z.string().describe("The next lesson's title, a few words in the lesson's language, in plain text with no $...$"),
      ...(chat.bound ? { mathly: z.boolean().optional().describe("true to offer Mathly's next lesson or unit named in your instructions") } : {}),
    },
    async ({ title, mathly: offered }: { title: string; mathly?: boolean }) => {
      if (chat.posed) return turnOver(chat, "next_lesson")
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
      if (chat.posed) return turnOver(chat, "propose_cards")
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
      if (chat.posed) return turnOver(chat, "rewrite_card")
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
  if (chat.review) return [showScene, askExercise, remember, setLanguage, lines, rewriteCard, ...(chat.folder ? [cropFigureTool(chat.folder)] : [])]
  return [
    notePlace,
    showScene,
    askExercise,
    markPad,
    markPhoto,
    remember,
    setLanguage,
    lines,
    ...(chat.exam ? [] : [proposeCards]),
    ...(chat.exam ? examTools(chat, chat.exam, out) : chat.folder || chat.bound ? [planLesson, nextLesson] : []),
    ...(chat.folder ? [cropFigureTool(chat.folder)] : []),
    ...(chat.mathly ? mathlyTools(chat) : []),
  ]
}

function mathlyTrouble(error: unknown) {
  const problem = error instanceof MathlyError ? error.problem : "unknown"
  log("mathly", problem, (error as Error)?.message)
  if (problem === "signed_out" || problem === "denied") out({ type: "mathly", state: "signed_out", ...(problem === "denied" ? { problem } : {}) })
  return problem
}

const mathlyRefusals = {
  signed_out: "The learner is signed out of Mathly, so it can't be read now. Teach without it.",
  denied: "This Mathly account can't read lessons here. Teach without it.",
  offline: "Skyra could not reach Mathly just now. Teach without it, or try again in a while.",
  unknown: "Mathly could not answer that just now. Teach without it.",
}

function mathlyTools(chat: Chat) {
  const reached = async (name: string, args: object) => {
    log("mathly", chat.id, name, JSON.stringify(args).slice(0, 200))
    try {
      const { text, isError } = await mathly.call(name, args)
      return isError ? refuse(text) : { content: [{ type: "text" as const, text }] }
    } catch (error) {
      return refuse(mathlyRefusals[mathlyTrouble(error)])
    }
  }
  const find = tool(
    "find_mathly",
    "Search Mathly's lessons by topic, or list its courses, or list one course's units and lessons in order. Give query to search, course to list that course, or neither to list every course.",
    {
      query: z.string().optional().describe("A few words to search lesson titles, summaries, units and courses for"),
      course: z.string().optional().describe("A course id or name from the list of courses"),
    },
    async ({ query, course }) => (query?.trim() ? reached("find_lessons", { query: query.trim(), limit: 10 }) : reached("browse_catalog", course?.trim() ? { course: course.trim() } : {})),
  )
  const read = tool(
    "read_mathly",
    "Read a Mathly lesson as Limn source, with an outline of its slides. A long lesson comes back as the outline only, then ask for the slides you need.",
    {
      key: z.string().describe("The lesson's key, from find_mathly or the list in your instructions"),
      slides: z.string().optional().describe('Only these slides: ids separated by commas, or outline numbers like "3-6"'),
    },
    async ({ key, slides }) => {
      const picked = slidesFrom(slides)
      return reached("get_lesson", { key, ...(picked ? { slides: picked } : {}) })
    },
  )
  return [find, read]
}

function planFrom(value: any): Plan | null {
  return value && typeof value.title === "string" && Array.isArray(value.concepts) ? { title: value.title, concepts: value.concepts } : null
}

const fieldsGuessed = new Map<string, Promise<Field | null>>()

async function subjectField(chat: Chat, folder: string, listing: Listing) {
  if (!fieldsGuessed.has(folder)) fieldsGuessed.set(folder, guessField(chat, listing))
  const field = await fieldsGuessed.get(folder)!
  if (!field) fieldsGuessed.delete(folder)
  else if (field !== "other") out({ type: "field", chat: chat.id, field })
  return field ?? "other"
}

async function guessField(chat: Chat, listing: Listing) {
  const named = fieldIn(chat.name)
  if (named) return named
  const text = `Subject: ${chat.name}\nFiles:\n${listing.files.slice(0, 40).join("\n") || "(none)"}`
  const said = await askAside(fieldRule, text, chat.provider, chat.model, null).catch(error => (log("field failed", chat.id, error), null))
  const field = fieldOf(said?.replace(/["'.]/g, "")) ?? fieldIn(said ?? "")
  log("field", chat.id, field ?? `unclear: ${said}`)
  return field
}

const addressing = {
  "": "When you write Arabic, address the learner in the masculine (اكتب، أجب), every time, unless they ask otherwise.",
  he: "The learner's pronouns are he/him. When you write Arabic, address him in the masculine (اكتب، أجب), every time.",
  she: "The learner's pronouns are she/her. When you write Arabic, address her in the feminine (اكتبي، أجيبي), every time.",
  they: "The learner's pronouns are they/them. When you write Arabic, address them in the plural (اكتبوا، أجيبوا), every time.",
}

async function systemPrompt(chat: Chat) {
  const listing = chat.folder ? await folderFiles(chat.folder) : null
  if (chat.folder && listing && (chat.field ?? "other") === "other") chat.field = await subjectField(chat, chat.folder, listing)
  const field = chat.field ?? "other"
  const parts = [chat.exam ? examiner(chat.exam, field, !!chat.folder) : teacher({ guess: chat.guess, field, figures: !!chat.folder })]
  if (chat.folder && listing && chat.exam) parts.push(examFiles(chat.name, listing))
  else if (chat.folder && listing) parts.push(subjectContext(chat.name, listing))
  if (chat.mathly) parts.push(mathlyLines)
  parts.push(addressing[chat.pronouns])
  if (chat.bound) {
    const [material, following] = await Promise.all([mathly.material(chat.bound).catch(error => (mathlyTrouble(error), null)), mathly.following(chat.bound).catch(() => null)])
    chat.following = following
    log("mathly material", chat.id, chat.bound.kind, material?.length ?? "failed", "next", following?.title ?? "none")
    parts.push(mathlyContext(chat.bound, material, following))
  }
  if (chat.memory) {
    const notes = readNotes(chat.memory)
    log("memory", chat.id, notes.length, "chars")
    parts.push(memoryContext(notes))
  }
  return parts.join("\n\n")
}

async function start(chat: Chat, claude: string, resume?: string) {
  const [known, prompt] = await Promise.all([resume ? getSessionInfo(resume, { dir: chat.cwd }).catch(() => undefined) : undefined, systemPrompt(chat), firstCheck])
  if (chat.closed) return
  log("start", chat.id, chat.model, `effort ${chat.effort ?? "default"}`)
  const q = query({
    prompt: chat.inbox as AsyncIterable<any>,
    options: {
      pathToClaudeCodeExecutable: claude,
      model: newerModel(chat.model)?.model ?? chat.model,
      ...(chat.effort ? { effort: chat.effort } : {}),
      cwd: chat.cwd,
      includePartialMessages: true,
      tools: [],
      mcpServers: { skyra: createSdkMcpServer({ name: "skyra", alwaysLoad: true, tools: chatTools(chat) }) },
      canUseTool: (name, input) => permit(chat, name, input),
      settingSources: [],
      strictMcpConfig: true,
      env: { ...process.env, ENABLE_CLAUDEAI_MCP_SERVERS: "false" },
      systemPrompt: prompt,
      stderr: (data: string) => process.stderr.write(data),
      ...(known ? { resume: chat.session } : { sessionId: chat.session }),
    },
  })
  chat.query = q
  pump(chat, q)
  try {
    await q.initializationResult()
  } catch {
    return
  }
  if (chat.query !== q || chat.closed) return
  chat.inbox.release()
  out({ type: "ready", chat: chat.id, session: chat.session, model: chat.model })
}

function providerOf(value: unknown): Id {
  return value === "codex" || value === "agy" || value === "api" ? value : "claude"
}

function unavailable(chat: unknown, id: Id) {
  absent.set(chat, `no_${id}`)
  report(chat, `no_${id}`, `${id} not found`)
}

const subjectFields: Record<string, Field> = { math: "maths", physics: "physics", chemistry: "chemistry" }

function open(msg: any) {
  const provider = providerOf(msg.provider)
  const learnsMathly = msg.mathly === true && mathly.signedIn()
  const exam = examFrom(msg.exam)
  const bound = learnsMathly && !exam ? boundFrom(msg.bound) : null
  const old = chats.get(msg.chat)
  if (old) close(old)
  absent.delete(msg.chat)
  if (provider === "claude" && !claude) return unavailable(msg.chat, "claude")
  if (msg.cwd && !existsSync(msg.cwd)) {
    log("folder gone", msg.chat, msg.cwd)
    return void absent.set(msg.chat, "folder_gone")
  }
  const chat: Chat = {
    id: msg.chat,
    provider,
    cwd: msg.cwd || homedir(),
    model: typeof msg.model === "string" && msg.model ? msg.model : provider === "claude" ? "sonnet" : "",
    effort: typeof msg.effort === "string" && msg.effort ? msg.effort : null,
    session: msg.resume || crypto.randomUUID(),
    folder: typeof msg.folder === "string" && msg.folder ? msg.folder : null,
    name: typeof msg.name === "string" && msg.name ? msg.name : typeof msg.folder === "string" ? basename(msg.folder) : "",
    field: fieldOf(msg.field) ?? (msg.folder ? null : (bound?.subject && subjectFields[bound.subject]) || "other"),
    memory: typeof msg.memory === "string" && msg.memory ? msg.memory : null,
    plan: planFrom(msg.plan),
    exam,
    review: msg.review === "card" || msg.review === "draft" ? msg.review : null,
    mathly: learnsMathly,
    bound,
    following: null,
    language: typeof msg.language === "string" ? msg.language : "",
    notation: typeof msg.notation === "string" ? msg.notation : "",
    guess: msg.guess !== false,
    pronouns: Object.hasOwn(addressing, msg.pronouns) ? msg.pronouns : "",
    wrote: false,
    teaching: new Teaching(
      (text, first) => tell(chat, text, first),
      () => out({ type: "drawing", chat: chat.id }),
    ),
    posed: false,
    card: null,
    padLines: 0,
    photo: false,
    inbox: createInbox(),
    query: null,
    steers: new Map(),
    held: null,
    busy: false,
    stopping: false,
    closed: false,
    dead: false,
    apiError: null,
    errorText: "",
    resetsAt: null,
    lostConnection: false,
    agent: null,
    closeTools: null,
    waiting: [],
    setup: null,
  }
  chats.set(msg.chat, chat)
  if (provider === "claude") start(chat, claude!, msg.resume)
  else if (provider === "api") chat.setup = openApi(chat, msg.resume)
  else chat.setup = openAgent(chat, provider, msg.resume)
}

async function openAgent(chat: Chat, id: AgentId, resume?: string) {
  const [provider, found, instructions] = await Promise.all([load(id), find(id), systemPrompt(chat)])
  if (chat.closed) return
  if (!found) {
    chats.delete(chat.id)
    return unavailable(chat.id, id)
  }
  mcp ??= provider.startMcpServer(log)
  const tools = chatTools(chat)
  const served = mcp.open(tools)
  chat.closeTools = served.close
  chat.agent = new provider.Session({
    chat: chat.id,
    command: [found.path],
    home: provider.home,
    instructions,
    mcp: { url: served.url, token: served.token, tools: tools.map(t => t.name) },
    shows: ["show_scene", "ask_exercise"],
    ...(chat.model ? { model: chat.model } : {}),
    ...(chat.effort ? { effort: chat.effort } : {}),
    resume,
    turn: chat,
    emit: message => fromAgent(chat, message),
    log,
  })
  log("start", chat.id, id, chat.model || "default", `effort ${chat.effort ?? "default"}`)
  const agent = chat.agent
  checking[id]?.then(() => !chat.closed && states.get(id)?.signedIn && agent.start())
}

async function openApi(chat: Chat, resume?: string) {
  const instructions = await systemPrompt(chat)
  if (chat.closed) return
  chat.agent = new ApiSession({
    chat: chat.id,
    home: join(apiData(), "providers", "api"),
    config: apiConfig,
    instructions,
    tools: chatTools(chat),
    shows: ["show_scene", "ask_exercise"],
    ...(chat.model ? { model: chat.model } : {}),
    ...(chat.effort ? { effort: chat.effort } : {}),
    resume,
    turn: chat,
    emit: message => fromAgent(chat, message),
    log,
  })
  log("start", chat.id, "api", chat.model || "default", `effort ${chat.effort ?? "default"}`)
  const agent = chat.agent
  checking.api?.then(() => !chat.closed && states.get("api")?.signedIn && agent.start())
}

function chatTools(chat: Chat) {
  if (!chat.folder) return skyraTools(chat)
  return [...skyraTools(chat), readPagesTool(chat.folder, (page, last) => out({ type: "reading", chat: chat.id, page, last })), findFilesTool(chat.folder)]
}

function fromAgent(chat: Chat, message: any) {
  if (chat.closed) return
  if (chat.card && (message.type === "done" || message.type === "steered")) {
    out(chat.card)
    chat.card = null
  }
  if (message.type !== "done") return out(message)
  resetTurn(chat)
  out(message)
  while (!chat.busy && chat.waiting.length) route(chat, chat.waiting.shift())
}

function asBlocks(content: string | any[]): Block[] {
  if (typeof content === "string") return [{ type: "text", text: content }]
  return content.map(b => (b.type === "image" ? { type: "image", data: b.source.data, mimeType: b.source.media_type } : b))
}

const languageNames = new Intl.DisplayNames(["en"], { type: "language" })

function withLanguage(chat: Chat, content: string | object[]) {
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

function withStuckNote(chat: Chat, content: string | object[]) {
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

function send(chat: Chat, content: string | object[], claude: string) {
  content = withLanguage(chat, withCardsNote(withStuckNote(chat, content)))
  if (chat.dead) {
    chat.dead = false
    chat.inbox = createInbox()
    start(chat, claude, chat.session)
  }
  resetTurn(chat)
  chat.busy = true
  if (chat.agent) chat.agent.send(asBlocks(content))
  else chat.inbox.push(content)
}

function steer(chat: Chat, id: string, text: string) {
  if (!chat.busy || chat.stopping) return log("steer after its turn", chat.id)
  if (chat.agent) return chat.agent.steer(id, asBlocks(text))
  const uuid = crypto.randomUUID()
  chat.steers.set(uuid, id)
  chat.inbox.push(text, { priority: "next", uuid })
}

function checkWork(chat: Chat, msg: any, claude: string) {
  const lines = Number.isInteger(msg.lines) && msg.lines > 0 ? msg.lines : 0
  const said = (note: string) => (typeof msg.text === "string" && msg.text ? `${msg.text}\n\n${note}` : note)
  if (typeof msg.typed === "string") {
    send(chat, said(`<pad_check>The learner pressed Check my work. They typed their working on the pad, ${lines} ${lines === 1 ? "line" : "lines"}, numbered:\n${msg.typed}</pad_check>`), claude)
    chat.padLines = lines
    return
  }
  let image: string
  try {
    image = readFileSync(msg.image).toString("base64")
  } catch (error) {
    report(chat.id, "unknown", `cannot read the pad image: ${error}`)
    return out({ type: "done", chat: chat.id, session: chat.session })
  }
  const text = said(`<pad_check>The learner pressed Check my work. Their pad is attached, ${lines} ${lines === 1 ? "line" : "lines"} numbered in grey on the left.</pad_check>`)
  send(chat, [{ type: "text", text }, { type: "image", source: { type: "base64", media_type: "image/png", data: image } }], claude)
  chat.padLines = lines
}

function sendPhoto(chat: Chat, text: string, { data, working }: Photo, claude: string) {
  const note = [working ? workingPhoto : problemPhoto, ...(chat.language ? [] : [unsetLanguage])].join("\n\n")
  send(chat, [{ type: "text", text: text ? `${text}\n\n${note}` : note }, { type: "image", source: { type: "base64", media_type: "image/jpeg", data } }], claude)
  chat.photo = working
}

function stop(chat: Chat) {
  if (chat.agent) return chat.agent.stop()
  if (!chat.busy || chat.stopping) return
  if (chat.inbox.unsend()) {
    resetTurn(chat)
    return out({ type: "done", chat: chat.id, session: chat.session })
  }
  chat.stopping = true
  const q = chat.query as (ReturnType<typeof query> & { interrupt(options: { cancelQueued: boolean }): Promise<unknown> }) | null
  q?.interrupt({ cancelQueued: true }).catch(error => log("interrupt failed", chat.id, error))
}

function close(chat: Chat) {
  chats.delete(chat.id)
  chat.closed = true
  chat.inbox.end()
  chat.query?.close()
  chat.agent?.close()
  chat.closeTools?.()
}

function dispatch(line: string) {
  let msg: any
  try {
    msg = JSON.parse(line)
  } catch {
    return log("bad line", line.slice(0, 200))
  }
  if (msg?.type === "open") return open(msg)
  if (msg?.type === "check") return check(msg.provider)
  if (msg?.type === "look") return look()
  if (msg?.type === "signin") return signIn(providerOf(msg.provider))
  if (msg?.type === "mathly") return void askMathly(msg)
  if (msg?.type === "phone") return void phones.answer(msg, tellPhones)
  if (msg?.type === "title")
    return void nameChat(msg)
      .catch(error => log("title failed", msg.chat, error))
      .then(title => out({ type: "title", chat: msg.chat, title: title || "" }))
  if (msg?.type === "syllabus")
    return void splitFolder(msg)
      .catch(error => (log("syllabus failed", msg.subject, error), { problem: "unknown" }))
      .then(answer => out({ type: "syllabus", subject: msg.subject, ...answer }))
  deliver(msg, line)
}

function tellPhones(news: News) {
  out({ type: "phone", ...news })
  if ("phones" in news) keepService(news.phones.length > 0).catch(error => log("service failed", (error as Error).message))
}

function deliver(msg: any, line: string) {
  const chat = chats.get(msg?.chat)
  if (!chat && (msg?.type === "send" || msg?.type === "check_pad")) {
    report(msg.chat, absent.get(msg.chat) ?? "unknown", `no open chat for ${line.slice(0, 200)}`)
    return out({ type: "done", chat: msg.chat, session: null })
  }
  if (!chat) return log("no open chat for", line.slice(0, 200))
  if (chat.setup) return void chat.setup.then(() => (chats.get(chat.id) === chat ? pass(chat, msg) : deliver(msg, line)))
  pass(chat, msg)
}

function pass(chat: Chat, msg: any) {
  if (chat.agent && chat.busy && (msg.type === "send" || msg.type === "check_pad")) return void chat.waiting.push(msg)
  route(chat, msg)
}

function route(chat: Chat, msg: any) {
  if (typeof msg.language === "string" && msg.language) chat.language = msg.language
  if (typeof msg.notation === "string") chat.notation = msg.notation
  if (msg.type === "send" && typeof msg.photo?.data === "string") sendPhoto(chat, msg.text, msg.photo, claude!)
  else if (msg.type === "send" && typeof msg.text === "string") send(chat, msg.text, claude!)
  else if (msg.type === "steer" && typeof msg.id === "string" && typeof msg.text === "string") steer(chat, msg.id, msg.text)
  else if (msg.type === "check_pad") checkWork(chat, msg, claude!)
  else if (msg.type === "plan") chat.plan = planFrom(msg.plan)
  else if (msg.type === "stop") stop(chat)
  else if (msg.type === "close") close(chat)
  else log("unknown message", JSON.stringify(msg).slice(0, 200))
}

async function askMathly(msg: any) {
  if (msg.op === "status") return out({ type: "mathly", state: mathly.signedIn() ? "signed_in" : "signed_out" })
  if (msg.op === "signout") {
    mathly.signOut()
    return out({ type: "mathly", state: "signed_out" })
  }
  if (msg.op === "signin") {
    try {
      await mathly.signIn(url => out({ type: "mathly", state: "signing_in", url }), typeof msg.page === "string" ? msg.page : "")
      log("mathly signed in")
      return out({ type: "mathly", state: "signed_in" })
    } catch (error) {
      const problem = error instanceof MathlyError ? error.problem : "unknown"
      log("mathly sign in", problem, (error as Error)?.message)
      return out({ type: "mathly", state: "signed_out", ...(problem === "signed_out" ? {} : { problem }) })
    }
  }
  if (msg.op === "catalog") {
    try {
      out({ type: "mathly", id: msg.id, catalog: await mathly.catalog(typeof msg.course === "string" && msg.course ? msg.course : undefined) })
    } catch (error) {
      out({ type: "mathly", id: msg.id, problem: mathlyTrouble(error) })
    }
  }
}

function sayHello() {
  out({ type: "hello", providers: ids.filter(id => states.has(id)).map(id => states.get(id)) })
}

async function checkClaude() {
  const asked = ++asks.claude
  claude = findClaude()
  const path = claude
  const [version, signedIn] = path ? await Promise.all([claudeVersion(path), isSignedIn(path)]) : [null, false]
  if (asked !== asks.claude) return null
  log("claude", path ?? "not found", version, signedIn ? "signed in" : "signed out")
  states.set("claude", { id: "claude", path, version, signedIn })
  sayHello()
  if (signedIn && path) claudeModels(path).then(models => models && asked === asks.claude && out({ type: "models", provider: "claude", models }))
  return signedIn
}

async function claudeModels(path: string): Promise<Model[] | null> {
  const q = query({
    prompt: createInbox() as AsyncIterable<any>,
    options: { pathToClaudeCodeExecutable: path, cwd: tmpdir(), tools: [], settingSources: [], strictMcpConfig: true, persistSession: false, env: { ...process.env, ENABLE_CLAUDEAI_MCP_SERVERS: "false" } },
  })
  try {
    const { models } = await Promise.race([q.initializationResult(), Bun.sleep(20_000).then(() => Promise.reject(new Error("no answer in 20 s")))])
    return models.filter(m => m.value !== "default" && !m.overflow).map(m => ({ id: m.value, name: newerModel(m.value)?.name ?? m.displayName, efforts: m.supportedEffortLevels ?? [], defaultEffort: null }))
  } catch (error) {
    log("claude models failed", (error as Error).message)
    return null
  } finally {
    q.close()
  }
}

async function checkAgent(id: AgentId) {
  const asked = ++asks[id]
  delete finding[id]
  const [provider, found] = await Promise.all([load(id), find(id)])
  const status = found ? await provider.status([found.path], provider.home, log) : null
  if (asked !== asks[id]) return null
  log(id, found?.path ?? "not found", found?.version, status?.signedIn ? "signed in" : "signed out")
  states.set(id, { id, path: found?.path ?? null, version: found?.version ?? null, signedIn: !!status?.signedIn })
  sayHello()
  if (status?.signedIn) out({ type: "models", provider: id, models: status.models })
  return !!status?.signedIn
}

async function checkApi() {
  const asked = ++asks.api
  const status = await apiStatus(apiConfig)
  if (asked !== asks.api) return null
  states.set("api", { id: "api", path: readApiConfig(apiConfig)?.baseUrl ?? "", version: null, signedIn: status.signedIn, ...(status.problem ? { problem: status.problem } : {}) })
  sayHello()
  if (status.signedIn && !status.problem) out({ type: "models", provider: "api", models: status.models })
  return status.signedIn
}

function check(id?: unknown) {
  if (id === "codex" || id === "agy") return (checking[id] = checkAgent(id))
  if (id === "api") return (checking.api = checkApi())
  if (id === "claude") return checkClaude()
  return checkClaude().then(() => Promise.all(checkedLater.map(check)))
}

function look() {
  for (const id of ["claude", "codex", "agy"] as const) {
    const seen = id === "claude" ? (findClaude() ?? "") : spot(id, { setting: process.env[id === "codex" ? "SKYRA_CODEX" : "SKYRA_AGY"] })
    if (seen === (spotted[id] ?? "")) continue
    spotted[id] = seen
    if (seen && states.get(id)?.path === null) check(id)
  }
}

async function signIn(id: Id) {
  if (id === "claude") {
    if (claude) await run([claude, "auth", "login", "--claudeai"], 300_000)
    return checkClaude()
  }
  if (id === "api") return check(id)
  const [provider, found] = await Promise.all([load(id), find(id)])
  if (found) {
    const { cmd, env } = provider.login([found.path], provider.home)
    await run(cmd, 300_000, env)
  }
  return check(id)
}

const namingRule =
  "You name chats for a list of chats in a learning app. A chat between a learner and their teacher comes next. Don't answer it or continue it. Reply with only its name: 2 to 6 words about what's being learned, in the language the learner writes in, sentence case, no quotes and no full stop. If nothing to learn has come up yet, reply with only: none"

const fieldRule = `You sort a learner's subject into one field for a learning app. The subject's name and the files in its folder come next. The fields are: ${fields.join(", ")}. Medicine, nursing, anatomy and nutrition are biology and health. History, geography, philosophy, economics, law and religion are humanities. A language, its grammar and its literature are languages. Mixed or unclear is other. Reply with the one field name that fits, and nothing else.`

async function askAside(rule: string, text: string, provider: Id, model: unknown, effort: unknown) {
  await firstCheck
  if (claude && states.get("claude")?.signedIn) return claudeAside(claude, rule, text)
  if (provider === "api" && (await checking.api)) return apiAside(rule, text, model)
  if (provider !== "claude" && provider !== "api" && (await checking[provider])) return agentAside(provider, rule, text, model, effort)
  return null
}

async function nameChat(msg: any) {
  if (typeof msg.text !== "string" || !msg.text.trim()) return ""
  const said = await askAside(namingRule, msg.text, providerOf(msg.provider), msg.model, msg.effort)
  const title = said?.replace(/\s+/g, " ").replace(/^["'“”«»]+|["'“”«»]+$/g, "").replace(/[\s.。]+$/, "").trim() ?? ""
  return title.length <= 80 && !/^none$/i.test(title) ? title : ""
}

async function splitFolder(msg: any) {
  await firstCheck
  if (!claude || !states.get("claude")?.signedIn) return { problem: "signed_out" }
  const folder = String(msg.folder)
  let lessons = null as Lesson[] | null
  const model = msg.provider === "claude" && msg.model ? msg.model : "sonnet"
  const q = query({
    prompt: syllabusPrompt(await folderFiles(folder)),
    options: {
      pathToClaudeCodeExecutable: claude,
      model: newerModel(model)?.model ?? model,
      ...(msg.provider === "claude" && msg.effort ? { effort: msg.effort } : {}),
      cwd: folder,
      tools: [],
      mcpServers: { skyra: createSdkMcpServer({ name: "skyra", alwaysLoad: true, tools: [syllabusTool(folder, found => (lessons = found)), readPagesTool(folder), findFilesTool(folder)] }) },
      canUseTool: async (name, input) =>
        name.startsWith("mcp__skyra__") ? { behavior: "allow" as const, updatedInput: input } : { behavior: "deny" as const, message: "Only Skyra's own tools work here." },
      settingSources: [],
      strictMcpConfig: true,
      persistSession: false,
      env: { ...process.env, ENABLE_CLAUDEAI_MCP_SERVERS: "false" },
      systemPrompt: syllabusRule,
      stderr: (data: string) => process.stderr.write(data),
    },
  })
  try {
    for await (const m of q) if (m.type === "result") break
  } finally {
    q.close()
  }
  log("syllabus", msg.subject, lessons?.length ?? "none set")
  return lessons ? { lessons } : { problem: "unknown" }
}

async function claudeAside(path: string, rule: string, text: string) {
  const q = query({
    prompt: text,
    options: { pathToClaudeCodeExecutable: path, model: "haiku", cwd: tmpdir(), tools: [], settingSources: [], strictMcpConfig: true, persistSession: false, maxTurns: 1, systemPrompt: rule, env: { ...process.env, ENABLE_CLAUDEAI_MCP_SERVERS: "false" } },
  })
  try {
    for await (const m of q) if (m.type === "result") return m.subtype === "success" ? m.result : null
    return null
  } finally {
    q.close()
  }
}

type Namer = { send(blocks: Block[]): unknown; close(): void }

async function firstReply(text: string, make: (emit: (m: any) => void) => Namer) {
  let said = ""
  const answer = Promise.withResolvers<string | null>()
  const agent = make(m => {
    if (m.type === "text") said += m.delta
    else if (m.type === "error") answer.resolve(null)
    else if (m.type === "done") answer.resolve(said)
  })
  agent.send([{ type: "text", text }])
  try {
    return await answer.promise
  } finally {
    agent.close()
  }
}

async function agentAside(id: AgentId, rule: string, text: string, model: unknown, effort: unknown) {
  const [provider, found] = await Promise.all([load(id), find(id)])
  if (!found) return null
  mcp ??= provider.startMcpServer(log)
  const served = mcp.open([])
  try {
    return await firstReply(text, emit => new provider.Session({
      chat: null,
      command: [found.path],
      home: provider.home,
      instructions: rule,
      mcp: { url: served.url, token: served.token, tools: [] },
      ...(typeof model === "string" && model ? { model } : {}),
      ...(typeof effort === "string" && effort ? { effort } : {}),
      turn: { wrote: false, posed: false, stopping: false },
      emit,
      log,
    }))
  } finally {
    served.close()
  }
}

function apiAside(rule: string, text: string, model: unknown) {
  return firstReply(text, emit => new ApiSession({
    chat: null,
    config: apiConfig,
    instructions: rule,
    tools: [],
    ...(typeof model === "string" && model ? { model } : {}),
    turn: { wrote: false, posed: false, stopping: false },
    emit,
    log,
  }))
}

type Provider = Awaited<ReturnType<typeof loadProvider>>

async function loadProvider(name: AgentId) {
  const [agent, { findCodex, findAgy, providerHome }, { startMcpServer }] = await Promise.all([
    name === "codex"
      ? import("./providers/codex.ts").then(m => ({ Session: m.CodexSession, status: m.codexStatus, login: m.codexLogin }))
      : import("./providers/agy.ts").then(m => ({ Session: m.AgySession, status: m.agyStatus, login: m.agyLogin })),
    import("./providers/find.ts"),
    import("./providers/mcp-http.ts"),
  ])
  const find = () => (name === "codex" ? findCodex({ setting: process.env.SKYRA_CODEX }) : findAgy({ setting: process.env.SKYRA_AGY }))
  return { name, home: providerHome(name), find, ...agent, startMcpServer }
}

const ids: Id[] = ["claude", "codex", "agy", "api"]
const checkedLater: Exclude<Id, "claude">[] = ["codex", "agy", "api"]
const apiConfig = join(apiData(), "api.json")
const mathly = new Mathly(join(apiData(), "mathly.json"))
const phones = new Phones(apiData())
const states = new Map<Id, State>()
const asks: Record<Id, number> = { claude: 0, codex: 0, agy: 0, api: 0 }
const loaded: Partial<Record<AgentId, Promise<Provider>>> = {}
const finding: Partial<Record<AgentId, Promise<Found | null>>> = {}
const checking: Partial<Record<Exclude<Id, "claude">, Promise<boolean | null>>> = {}
const spotted: Partial<Record<Id, string>> = {}
const load = (id: AgentId) => (loaded[id] ??= loadProvider(id))
const find = (id: AgentId) => (finding[id] ??= load(id).then(provider => provider.find()))
let mcp: McpHttp | null = null
let claude = findClaude()
const firstCheck = checkClaude().then(signedIn => {
  if (signedIn === false) {
    if (claude) report(undefined, "signed_out", "claude auth status says not logged in")
    else report(undefined, "no_claude", "claude not found on PATH or in ~/.local/bin")
  }
  for (const id of checkedLater) check(id)
})
for await (const line of console) {
  if (line.trim()) dispatch(line)
}
for (const chat of [...chats.values()]) close(chat)
process.exit(0)
