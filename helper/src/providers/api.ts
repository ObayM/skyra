import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { z } from "../../vendor/agent.js"
import { apiKind, type Kind } from "./errors.ts"
import { smallPage } from "./pages.ts"
import type { Block, Model, Status, Turn } from "./types.ts"

type Tool = { name: string; description: string; inputSchema: Record<string, any>; handler: (args: any, extra: unknown) => Promise<any> }
type Call = { id: string; name: string; arguments: string }

export type ApiConfig = { preset: string; baseUrl: string; key: string }

export type Usage = { input: number; cached: number; output: number; cost: number | null }

export type ApiOptions = {
  chat: unknown
  home?: string
  config: () => ApiConfig | null
  instructions: string
  tools: Tool[]
  shows?: string[]
  model?: string
  effort?: string
  resume?: string
  turn: Turn
  emit: (msg: object) => void
  spent?: (usage: Usage) => void
  log?: (...parts: unknown[]) => void
}

export const efforts = ["none", "low", "medium", "high"]
export const historyBudget = 400_000
export const imagesNote = "The images from the tool results above."
export const oldPages = "[They are left out now to save space. Read the pages again if you need them.]"
export const oldImage = "[An image the learner sent earlier, left out now to save space.]"
const imageWeight = 20_000
const maxSteps = 30
const notChat = /embed|whisper|tts|dall-e|moderation|transcri|realtime|audio|image|sora/i
const imageRefusal = /image|vision|multimodal|modalit/i

class ApiError extends Error {
  constructor(
    readonly status: number | null,
    message: string,
    readonly retryAfter: string | null = null,
  ) {
    super(message)
  }
}

export function readApiConfig(file: string): ApiConfig | null {
  try {
    const saved = JSON.parse(readFileSync(file, "utf8"))
    const preset = typeof saved?.preset === "string" ? saved.preset : "custom"
    const baseUrl = typeof saved?.baseUrl === "string" ? saved.baseUrl.trim().replace(/\/+$/, "") : ""
    const key = typeof saved?.key === "string" ? saved.key.trim() : ""
    return baseUrl && (key || preset === "local") ? { preset, baseUrl, key } : null
  } catch {
    return null
  }
}

const headers = (config: ApiConfig) => ({ "content-type": "application/json", ...(config.key ? { authorization: `Bearer ${config.key}` } : {}) })

export function apiModels(list: any): Model[] {
  const data: any[] = Array.isArray(list?.data) ? list.data : []
  return data
    .filter(m => typeof m?.id === "string" && m.id && !notChat.test(m.id) && (m.type ?? "language") === "language" && (m.architecture?.output_modalities ?? ["text"]).includes("text"))
    .map(m => ({ id: m.id, name: typeof m.name === "string" && m.name ? m.name : m.id, efforts, defaultEffort: "high" }))
}

export async function apiStatus(config: ApiConfig | null): Promise<Status & { problem?: Kind }> {
  if (!config) return { signedIn: false, models: [] }
  let response: Response
  try {
    response = await fetch(`${config.baseUrl}/models`, { headers: headers(config), signal: AbortSignal.timeout(15_000) })
  } catch {
    return { signedIn: true, models: [], problem: "offline" }
  }
  if (!response.ok) {
    const kind = apiKind(response.status, await response.text().catch(() => ""))
    return { signedIn: kind !== "signed_out", models: [], problem: kind }
  }
  try {
    return { signedIn: true, models: apiModels(await response.json()) }
  } catch {
    return { signedIn: true, models: [], problem: "unknown" }
  }
}

const partOf = (block: Block) => (block.type === "text" ? { type: "text", text: block.text } : { type: "image_url", image_url: { url: `data:${block.mimeType};base64,${block.data}` } })

const contentOf = (blocks: Block[]) => (blocks.length === 1 && blocks[0].type === "text" ? blocks[0].text : blocks.map(partOf))

const refuse = (text: string) => ({ content: [{ type: "text", text }], isError: true })

const hasImage = (message: any) => Array.isArray(message.content) && message.content.some((p: any) => p.type === "image_url")

const isNote = (message: any) => message.role === "user" && Array.isArray(message.content) && message.content[0]?.text === imagesNote

const refusesImages = (status: number | null, message: string) => status !== null && status >= 400 && ![401, 402, 403, 429].includes(status) && imageRefusal.test(message)

function toolText(result: any, images: boolean) {
  const content: any[] = result?.content ?? []
  const text = content.filter(p => p.type === "text").map(p => p.text).join("\n")
  const pictures = content.some(p => p.type === "image")
  const unseen = pictures && !images ? " It gave an image too, which this model can't see." : ""
  return `${result?.isError ? "Error: " : ""}${text || (pictures && images ? "The images follow." : "Done.")}${unseen}`
}

function functionOf(tool: Tool) {
  const { $schema, ...parameters } = z.toJSONSchema(z.object(tool.inputSchema)) as Record<string, unknown>
  return { type: "function", function: { name: tool.name, description: tool.description, parameters } }
}

function assistant(text: string, calls: Call[]) {
  if (!calls.length) return { role: "assistant", content: text }
  return { role: "assistant", content: text || null, tool_calls: calls.map(c => ({ id: c.id, type: "function", function: { name: c.name, arguments: c.arguments || "{}" } })) }
}

function weight(message: any) {
  const parts: any[] = Array.isArray(message.content) ? message.content : [{ type: "text", text: message.content ?? "" }]
  const calls = (message.tool_calls ?? []).reduce((sum: number, c: any) => sum + c.function.arguments.length, 0)
  return calls + parts.reduce((sum, p) => sum + (p.type === "image_url" ? imageWeight : (p.text ?? "").length), 0)
}

export function trim(messages: any[], budget = historyBudget) {
  let total = messages.reduce((sum, m) => sum + weight(m), 0)
  let from = 0
  while (total > budget) {
    const next = messages.findIndex((m, i) => i > from && m.role === "user")
    if (next < 0) break
    for (; from < next; from++) total -= weight(messages[from])
  }
  return messages.slice(from)
}

async function* chunks(body: ReadableStream<Uint8Array>) {
  const decoder = new TextDecoder()
  let buffer = ""
  const reader = body.getReader()
  while (true) {
    const { done, value } = await reader.read()
    if (done) return
    buffer += decoder.decode(value, { stream: true })
    let end
    while ((end = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, end).trim()
      buffer = buffer.slice(end + 1)
      if (!line.startsWith("data:")) continue
      const data = line.slice(5).trim()
      if (data === "[DONE]") return
      try {
        yield JSON.parse(data)
      } catch {}
    }
  }
}

async function failure(response: Response) {
  const text = await response.text().catch(() => "")
  let message = text
  try {
    const error = JSON.parse(text)?.error
    if (error) message = [error.message, error.metadata?.raw].filter(Boolean).join(" ")
  } catch {}
  return new ApiError(response.status, `${response.status} ${message.slice(0, 500)}`.trim(), response.headers.get("retry-after"))
}

function resetsFrom(retryAfter: string | null) {
  const seconds = Number(retryAfter)
  return retryAfter && Number.isFinite(seconds) && seconds > 0 ? new Date(Date.now() + seconds * 1000).toISOString() : null
}

export class ApiSession {
  readonly session: string
  private messages: any[] = []
  private loaded = false
  private busy = false
  private closed = false
  private readied = false
  private reasoning = true
  private images = true
  private pictured: Call[] = []
  private abort: AbortController | null = null
  private steers: { id: string; blocks: Block[] }[] = []
  private usage: Usage = { input: 0, cached: 0, output: 0, cost: null }
  private tools: Map<string, Tool>
  private functions: object[]
  private log: (...parts: unknown[]) => void

  constructor(private opts: ApiOptions) {
    this.session = opts.resume && /^[\w-]+$/.test(opts.resume) ? opts.resume : crypto.randomUUID()
    this.tools = new Map(opts.tools.map(t => [t.name, t]))
    this.functions = opts.tools.map(functionOf)
    this.log = opts.log ?? (() => {})
  }

  async start() {
    if (!this.readied && !this.closed) {
      this.readied = true
      this.opts.emit({ type: "ready", chat: this.opts.chat, session: this.session, model: this.opts.model ?? null })
    }
    return !this.closed
  }

  async send(blocks: Block[]) {
    const turn = this.opts.turn
    turn.wrote = turn.posed = turn.stopping = false
    this.busy = true
    this.steers = []
    this.usage = { input: 0, cached: 0, output: 0, cost: null }
    const began = Date.now()
    this.load()
    this.messages.push({ role: "user", content: contentOf(blocks) })
    try {
      const config = this.opts.config()
      if (!config) throw new ApiError(401, "no endpoint set up")
      await this.start()
      await this.loop(config)
    } catch (error) {
      if (!turn.stopping && !this.closed) this.fail(error)
    }
    this.opts.spent?.(this.usage)
    if (this.closed) return
    this.save()
    const { input, cached, output, cost } = this.usage
    this.log("turn", this.opts.chat, cost === null ? "$?" : `$${cost.toFixed(4)}`, `${Date.now() - began}ms`, `in ${input} cached ${cached} out ${output}`, this.opts.model)
    this.finish()
  }

  steer(id: string, blocks: Block[]) {
    if (!this.busy || this.opts.turn.stopping) return this.log("api steer dropped", this.opts.chat)
    this.steers.push({ id, blocks })
  }

  stop() {
    if (!this.busy || this.opts.turn.stopping) return
    this.opts.turn.stopping = true
    this.abort?.abort()
  }

  close() {
    this.closed = true
    this.abort?.abort()
  }

  private async loop(config: ApiConfig) {
    const turn = this.opts.turn
    for (let step = 0; step < maxSteps && !this.closed; step++) {
      this.takeSteers()
      this.forgetImages()
      const { text, calls } = await this.step(config)
      if (text || calls.length) this.messages.push(assistant(text, calls))
      if (calls.length) await this.runTools(calls)
      if (turn.stopping || this.closed) return
      if (this.steers.length) continue
      if (!calls.length || turn.posed) return
    }
  }

  private takeSteers() {
    const turn = this.opts.turn
    for (const { id, blocks } of this.steers.splice(0)) {
      this.messages.push({ role: "user", content: contentOf(blocks) })
      turn.wrote = turn.posed = false
      this.opts.emit({ type: "steered", chat: this.opts.chat, id })
    }
  }

  private forgetImages() {
    const turn = this.messages.findLastIndex(m => m.role === "user" && !isNote(m))
    const read = this.messages.findLastIndex(m => isNote(m) && hasImage(m))
    for (const message of this.messages.filter((m, i) => hasImage(m) && (i < turn || (isNote(m) && i !== read)))) {
      message.content = isNote(message) ? [{ type: "text", text: imagesNote }, { type: "text", text: oldPages }] : message.content.map((p: any) => (p.type === "image_url" ? { type: "text", text: oldImage } : p))
    }
  }

  private async step(config: ApiConfig) {
    const turn = this.opts.turn
    let text = ""
    let calls: Call[] = []
    let opened = false
    this.abort = new AbortController()
    try {
      const response = await this.post(config, this.abort.signal)
      for await (const chunk of chunks(response.body!)) {
        if (chunk.error) throw new ApiError(Number(chunk.error.code) || null, String(chunk.error.message ?? "stream error"))
        if (chunk.usage) this.count(chunk.usage)
        const delta = chunk.choices?.[0]?.delta
        for (const part of delta?.tool_calls ?? []) this.collect(calls, part)
        if (typeof delta?.content !== "string" || !delta.content || turn.stopping) continue
        text += delta.content
        if (!opened && turn.wrote) this.opts.emit({ type: "text", chat: this.opts.chat, delta: "\n\n" })
        opened = turn.wrote = true
        this.opts.emit({ type: "text", chat: this.opts.chat, delta: delta.content })
      }
    } catch (error) {
      if (!turn.stopping) throw error
      calls = []
    } finally {
      this.abort = null
    }
    return { text, calls: calls.filter(Boolean).map((c, i) => ({ ...c, id: c.id || `call_${i}` })) }
  }

  private async post(config: ApiConfig, signal: AbortSignal): Promise<Response> {
    const response = await fetch(`${config.baseUrl}/chat/completions`, { method: "POST", headers: headers(config), body: JSON.stringify(this.request()), signal })
    if (response.ok) return response
    const error = await failure(response)
    if (this.reasoning && this.opts.effort && response.status === 400 && /reasoning/i.test(error.message)) {
      this.reasoning = false
      this.log("api retry without reasoning_effort", this.opts.chat, error.message)
      return this.post(config, signal)
    }
    if (this.images && refusesImages(response.status, error.message)) {
      this.images = false
      this.log("api model takes text only", this.opts.chat, error.message)
      if (await this.asText()) return this.post(config, signal)
    }
    throw error
  }

  private request() {
    return {
      model: this.opts.model,
      messages: [{ role: "system", content: this.opts.instructions }, ...this.messages],
      ...(this.functions.length ? { tools: this.functions } : {}),
      ...(this.reasoning && this.opts.effort ? { reasoning_effort: this.opts.effort } : {}),
      stream: true,
      stream_options: { include_usage: true },
    }
  }

  private collect(calls: Call[], part: any) {
    const call = (calls[Number.isInteger(part.index) ? part.index : calls.length] ??= { id: "", name: "", arguments: "" })
    if (part.id) call.id = part.id
    if (typeof part.function?.arguments === "string") call.arguments += part.function.arguments
    if (!part.function?.name || call.name) return
    call.name = part.function.name
    const turn = this.opts.turn
    if (this.opts.shows?.includes(call.name) && !turn.stopping && !turn.posed) this.opts.emit({ type: "drawing", chat: this.opts.chat })
  }

  private async runTools(calls: Call[]) {
    const images: object[] = []
    this.pictured = []
    for (const call of calls) {
      const result = await this.call(call)
      const pictures = this.images ? (result?.content ?? []).filter((p: any) => p.type === "image") : []
      if (pictures.length) this.pictured.push(call)
      images.push(...pictures.map(partOf))
      this.messages.push({ role: "tool", tool_call_id: call.id, content: toolText(result, this.images) })
    }
    if (images.length) this.messages.push({ role: "user", content: [{ type: "text", text: imagesNote }, ...images] })
  }

  private async asText() {
    const calls = this.pictured.splice(0)
    const note = this.messages.findLastIndex(m => isNote(m) && hasImage(m))
    if (!calls.length || note < 0) return false
    this.messages.splice(note, 1)
    for (const call of calls) this.messages.findLast(m => m.tool_call_id === call.id).content = toolText(await this.call(call), false)
    return true
  }

  private async call(call: Call) {
    const tool = this.tools.get(call.name)
    if (!tool) return refuse(`There is no tool called ${call.name}.`)
    let args: unknown
    try {
      args = call.arguments.trim() ? JSON.parse(call.arguments) : {}
    } catch {
      return refuse("The arguments were not valid JSON. Call the tool again with a JSON object.")
    }
    const parsed = z.object(tool.inputSchema).safeParse(args)
    if (!parsed.success) return refuse(z.prettifyError(parsed.error))
    try {
      return await tool.handler(parsed.data, { images: this.images, look: smallPage })
    } catch (error) {
      return refuse(`The tool failed: ${(error as Error).message}`)
    }
  }

  private count(usage: any) {
    this.usage.input += usage.prompt_tokens ?? 0
    this.usage.cached += usage.prompt_tokens_details?.cached_tokens ?? 0
    this.usage.output += usage.completion_tokens ?? 0
    if (typeof usage.cost === "number") this.usage.cost = (this.usage.cost ?? 0) + usage.cost
  }

  private fail(error: unknown) {
    const status = error instanceof ApiError ? error.status : null
    const message = (error as Error)?.message ?? String(error)
    const refused = refusesImages(status, message) && this.dropImages()
    const kind = refused ? "images" : apiKind(status, message)
    const resetsAt = kind === "limit" && error instanceof ApiError ? resetsFrom(error.retryAfter) : null
    this.opts.emit({ type: "error", chat: this.opts.chat, kind, message, ...(resetsAt ? { resetsAt } : {}) })
  }

  private dropImages() {
    let dropped = false
    for (const message of this.messages) {
      if (!Array.isArray(message.content)) continue
      message.content = message.content.map((part: any) => {
        if (part.type !== "image_url") return part
        dropped = true
        return { type: "text", text: "[An image was here, but this model can't take images.]" }
      })
    }
    return dropped
  }

  private finish() {
    this.busy = false
    this.opts.turn.stopping = false
    this.opts.emit({ type: "done", chat: this.opts.chat, session: this.session })
  }

  private file() {
    return this.opts.home ? join(this.opts.home, "sessions", `${this.session}.json`) : null
  }

  private load() {
    const file = this.file()
    if (this.loaded || !file) return
    this.loaded = true
    try {
      const saved = JSON.parse(readFileSync(file, "utf8"))
      if (Array.isArray(saved?.messages)) this.messages = saved.messages
    } catch {}
  }

  private save() {
    this.messages = trim(this.messages)
    const file = this.file()
    if (!file) return
    try {
      mkdirSync(dirname(file), { recursive: true })
      writeFileSync(`${file}.tmp`, JSON.stringify({ messages: this.messages }))
      renameSync(`${file}.tmp`, file)
    } catch (error) {
      this.log("api session not saved", this.opts.chat, (error as Error).message)
    }
  }
}
