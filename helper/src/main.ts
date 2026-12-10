import { existsSync } from "node:fs"
import { homedir } from "node:os"
import { join, resolve } from "node:path"
import { query, getSessionInfo, createSdkMcpServer, tool, z, USAGE_LIMIT_ERROR_PREFIXES } from "../vendor/agent.js"
import { teacher, bookContext } from "./teacher.ts"
import { compileScene } from "./scene.ts"
import { compileExercise } from "./exercise.ts"

type Kind = "no_claude" | "signed_out" | "limit" | "offline" | "unknown"

type Inbox = ReturnType<typeof createInbox>

type Chat = {
  id: unknown
  cwd: string
  model: string
  session: string
  book: string | null
  pages: number
  wrote: boolean
  posed: boolean
  inbox: Inbox
  query: ReturnType<typeof query> | null
  busy: boolean
  stopping: boolean
  closed: boolean
  dead: boolean
  apiError: string | null
  errorText: string
  resetsAt: string | null
  lostConnection: boolean
}

const out = (msg: object) => process.stdout.write(JSON.stringify(msg) + "\n")
const log = (...parts: unknown[]) => console.error("[helper]", ...parts)
const chats = new Map<unknown, Chat>()

function findClaude() {
  const local = join(process.env.HOME || homedir(), ".local/bin/claude")
  return Bun.which("claude") ?? (existsSync(local) ? local : null)
}

async function run(cmd: string[], timeout = 15_000) {
  try {
    const proc = Bun.spawn(cmd, { stdin: "ignore", stdout: "pipe", stderr: "ignore", timeout })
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
  let ended = false
  return {
    push(text: string) {
      queue.push({ type: "user", message: { role: "user", content: text }, parent_tool_use_id: null })
      wake?.()
    },
    end() {
      ended = true
      wake?.()
    },
    async *[Symbol.asyncIterator]() {
      while (true) {
        while (queue.length) yield queue.shift()!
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
  const failed = !chat.stopping && (m.is_error || m.subtype !== "success")
  if (failed) {
    const text = [...new Set([chat.errorText, m.result, ...(m.errors ?? [])].filter(Boolean))].join(" | ")
    let kind = classify(text, chat.apiError)
    if (kind === "unknown" && chat.lostConnection) kind = "offline"
    if (kind === "unknown" && chat.resetsAt) kind = "limit"
    report(chat.id, kind, text || m.subtype, kind === "limit" ? chat.resetsAt : null)
  }
  chat.session = m.session_id || chat.session
  const u = m.usage ?? {}
  log("turn", chat.id, `$${m.total_cost_usd?.toFixed(4)}`, `${m.duration_ms}ms`, `in ${u.input_tokens} cache read ${u.cache_read_input_tokens} write ${u.cache_creation_input_tokens} out ${u.output_tokens}`)
  resetTurn(chat)
  out({ type: "done", chat: chat.id, session: chat.session })
}

const shows = ["mcp__skyra__show_scene", "mcp__skyra__ask_exercise"]
const allowed = ["mcp__skyra__note_place", ...shows]

function handle(chat: Chat, m: any) {
  if (m.type === "stream_event") {
    const e = m.event
    if (chat.stopping || chat.posed || m.parent_tool_use_id !== null) return
    if (e.type === "content_block_start" && e.content_block.type === "text" && chat.wrote)
      out({ type: "text", chat: chat.id, delta: "\n\n" })
    if (e.type === "content_block_start" && e.content_block.type === "tool_use" && shows.includes(e.content_block.name))
      out({ type: "drawing", chat: chat.id })
    if (e.type === "content_block_delta" && e.delta.type === "text_delta") {
      chat.wrote = true
      out({ type: "text", chat: chat.id, delta: e.delta.text })
    }
  } else if (m.type === "system" && m.subtype === "init") {
    chat.session = m.session_id
    log("init", chat.id, JSON.stringify({ tools: m.tools, mcp: m.mcp_servers }))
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
  } else if (m.type === "result") {
    finish(chat, m)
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

function isBook(chat: Chat, path: unknown) {
  return !!chat.book && typeof path === "string" && resolve(path) === resolve(chat.book)
}

function firstPage(pages: unknown) {
  return Number.parseInt(String(pages ?? "1"), 10) || 1
}

async function permit(chat: Chat, name: string, input: Record<string, unknown>) {
  if (allowed.includes(name)) return { behavior: "allow" as const, updatedInput: input }
  if (name === "Read" && isBook(chat, input.file_path)) {
    out({ type: "reading", chat: chat.id, page: firstPage(input.pages) })
    return { behavior: "allow" as const, updatedInput: input }
  }
  log("denied", chat.id, name, JSON.stringify(input).slice(0, 200))
  return { behavior: "deny" as const, message: "Skyra only allows reading the book the learner opened." }
}

const turnOver = { content: [{ type: "text" as const, text: "The learner already has an exercise card from this turn. End your turn now." }], isError: true }

function skyraServer(chat: Chat) {
  const notePlace = tool(
    "note_place",
    "Save where the lesson is, so the learner can pick up there next time. Call it when the lesson moves to a new topic, or to a new page once you have read it.",
    {
      page: z.number().int().positive().optional().describe("The book page the lesson is on, if a book is open"),
      topic: z.string().describe("The concept being taught, in a few words and in the learner's language, like \"Quantum numbers\". Never just the page number."),
    },
    async ({ page, topic }) => {
      out({ type: "place", chat: chat.id, ...(page ? { page } : {}), topic })
      return { content: [{ type: "text", text: "Saved." }] }
    },
  )
  const showScene = tool(
    "show_scene",
    "Show the learner one interactive Limn scene in the chat, right after what you have written so far. If the scene doesn't compile, you get the error back and the learner sees nothing, so fix it and call again.",
    {
      limn: z.string().describe("Limn source for exactly one scene block, scene plane { ... } or scene numberline { ... }"),
      title: z.string().optional().describe("A short caption above the scene, in the language of your reply"),
    },
    async ({ limn, title }) => {
      if (chat.posed) return turnOver
      const compiled = await compileScene(limn)
      if ("error" in compiled) {
        log("scene refused", chat.id, compiled.error.replaceAll("\n", " / "))
        return { content: [{ type: "text", text: compiled.error }], isError: true }
      }
      if (chat.stopping) return { content: [{ type: "text", text: "The learner stopped the reply." }] }
      out({ type: "scene", chat: chat.id, scene: compiled.scene, ...(title ? { title } : {}) })
      chat.wrote = false
      return { content: [{ type: "text", text: "Shown." }] }
    },
  )
  const askExercise = tool(
    "ask_exercise",
    "Show the learner one exercise card in the chat. The app checks the answer itself. It returns at once, then end your turn: the result comes back as the next message. If it doesn't compile, you get the error and the learner sees nothing.",
    {
      limn: z.string().describe("Limn source for exactly one quiz { ... } or numeric { ... } block"),
      guess: z.boolean().optional().describe("true for a guess before you explain. Mark the real answer with * as usual. The learner sees no right or wrong and earns no star"),
      number: z.number().int().positive().optional().describe("Its place in a set of exercises, like 2 in 2 of 3"),
      total: z.number().int().positive().optional().describe("How many exercises the set has"),
    },
    async ({ limn, guess, number, total }) => {
      if (chat.posed) return turnOver
      const compiled = await compileExercise(limn, !!guess)
      if ("error" in compiled) {
        log("exercise refused", chat.id, compiled.error.replaceAll("\n", " / "))
        return { content: [{ type: "text", text: compiled.error }], isError: true }
      }
      if (chat.stopping) return { content: [{ type: "text", text: "The learner stopped the reply." }] }
      out({ type: "exercise", chat: chat.id, exercise: compiled.exercise, ...(guess ? { guess } : {}), ...(number && total ? { number, total } : {}) })
      chat.posed = true
      return { content: [{ type: "text", text: "Shown under your text. Your turn is over: write nothing more until the result comes." }] }
    },
  )
  return createSdkMcpServer({ name: "skyra", alwaysLoad: true, tools: [notePlace, showScene, askExercise] })
}

async function start(chat: Chat, claude: string, resume?: string) {
  const known = resume ? await getSessionInfo(resume, { dir: chat.cwd }).catch(() => undefined) : undefined
  if (chat.closed) return
  const q = query({
    prompt: chat.inbox as AsyncIterable<any>,
    options: {
      pathToClaudeCodeExecutable: claude,
      model: chat.model,
      cwd: chat.cwd,
      includePartialMessages: true,
      tools: chat.book ? ["Read"] : [],
      mcpServers: { skyra: skyraServer(chat) },
      canUseTool: (name, input) => permit(chat, name, input),
      settingSources: [],
      strictMcpConfig: true,
      env: { ...process.env, ENABLE_CLAUDEAI_MCP_SERVERS: "false" },
      systemPrompt: chat.book ? `${teacher}\n\n${bookContext(chat.book, chat.pages)}` : teacher,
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
  if (chat.query === q && !chat.closed) out({ type: "ready", chat: chat.id, session: chat.session, model: chat.model })
}

function open(msg: any, claude: string | null) {
  if (!claude) return report(msg.chat, "no_claude", "claude not found")
  const old = chats.get(msg.chat)
  if (old) close(old)
  const chat: Chat = {
    id: msg.chat,
    cwd: msg.cwd || homedir(),
    model: msg.model || "sonnet",
    session: msg.resume || crypto.randomUUID(),
    book: msg.book || null,
    pages: msg.pages || 0,
    wrote: false,
    posed: false,
    inbox: createInbox(),
    query: null,
    busy: false,
    stopping: false,
    closed: false,
    dead: false,
    apiError: null,
    errorText: "",
    resetsAt: null,
    lostConnection: false,
  }
  chats.set(msg.chat, chat)
  start(chat, claude, msg.resume)
}

function send(chat: Chat, text: string, claude: string) {
  if (chat.dead) {
    chat.dead = false
    chat.inbox = createInbox()
    start(chat, claude, chat.session)
  }
  resetTurn(chat)
  chat.busy = true
  chat.inbox.push(text)
}

function stop(chat: Chat) {
  if (!chat.busy || chat.stopping) return
  chat.stopping = true
  chat.query?.interrupt().catch(error => log("interrupt failed", chat.id, error))
}

function close(chat: Chat) {
  chats.delete(chat.id)
  chat.closed = true
  chat.inbox.end()
  chat.query?.close()
}

function dispatch(line: string) {
  let msg: any
  try {
    msg = JSON.parse(line)
  } catch {
    return log("bad line", line.slice(0, 200))
  }
  if (msg?.type === "open") return open(msg, claude)
  if (msg?.type === "check") return check()
  if (msg?.type === "signin") return signIn()
  const chat = chats.get(msg?.chat)
  if (!chat) return report(msg?.chat, "unknown", `no open chat for ${line.slice(0, 200)}`)
  if (msg.type === "send" && typeof msg.text === "string") send(chat, msg.text, claude!)
  else if (msg.type === "stop") stop(chat)
  else if (msg.type === "close") close(chat)
  else log("unknown message", line.slice(0, 200))
}

async function hello() {
  const [version, signedIn] = claude ? await Promise.all([claudeVersion(claude), isSignedIn(claude)]) : [null, false]
  out({ type: "hello", claude, version, signedIn })
  return signedIn
}

async function check() {
  claude = findClaude()
  await hello()
}

async function signIn() {
  if (claude) await run([claude, "auth", "login", "--claudeai"], 300_000)
  await check()
}

let claude = findClaude()
if (!(await hello())) {
  if (claude) report(undefined, "signed_out", "claude auth status says not logged in")
  else report(undefined, "no_claude", "claude not found on PATH or in ~/.local/bin")
}
for await (const line of console) {
  if (line.trim()) dispatch(line)
}
for (const chat of [...chats.values()]) close(chat)
process.exit(0)
