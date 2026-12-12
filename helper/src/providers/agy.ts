import { Database } from "bun:sqlite"
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve, sep } from "node:path"
import { agyKind, agyResetsAt, type Kind } from "./errors.ts"
import { dispose, probe, RpcError, spawnRpc, type Rpc } from "./rpc.ts"
import type { Block, Model, SessionOptions, Status } from "./types.ts"

const appData = "antigravity-acp"
const lockSettings = { toolPermission: "strict", enableTerminalSandbox: true, allowNonWorkspaceAccess: false }
const errorStep = 17
const restartWait = 2000
const greeting = {
  protocolVersion: 1,
  clientCapabilities: { fs: { readTextFile: false, writeTextFile: false }, terminal: false },
  clientInfo: { name: "skyra", title: "Skyra", version: "0.1" },
}

const directTitle = /^Run mcp_skyra_([A-Za-z0-9_]+)\??$/
const proxiedTitle = /^MCP Tool ([A-Za-z0-9_]+)\??$/

const toolNames = (tools: string[]) => `Your Skyra tools are named ${tools.map(name => `mcp_skyra_${name}`).join(", ")}. Where these instructions name one without mcp_skyra_, call it by that full name.`

const record = (value: unknown) => (value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null)

export function skyraTool(call: { title?: unknown; rawInput?: unknown }, tools: string[]) {
  const title = typeof call?.title === "string" ? call.title.trim() : ""
  const raw = record(call?.rawInput)
  if (raw && "CommandLine" in raw) return null
  const proxied = proxiedTitle.exec(title)?.[1]
  if (proxied) return raw?.ServerName === "skyra" && raw.ToolName === proxied && tools.includes(proxied) ? proxied : null
  const direct = directTitle.exec(title)?.[1]
  if (!direct || !tools.includes(direct)) return null
  if (raw && ("ServerName" in raw || "ToolName" in raw) && (raw.ServerName !== "skyra" || raw.ToolName !== direct)) return null
  return direct
}

const died = (error: unknown) => error instanceof RpcError && error.code === -32099

export function unknownTool(update: any) {
  const name = typeof update?.name === "string" ? update.name : null
  return name !== null && update.status === "failed" && update.title === `Run ${name}` && update.rawOutput === `unknown tool: "${name}" — check spelling`
}

export function writeProfile(home: string) {
  const dir = join(home, appData)
  mkdirSync(dir, { recursive: true })
  const file = join(dir, "settings.json")
  let settings: Record<string, unknown> = {}
  try {
    settings = record(JSON.parse(readFileSync(file, "utf8"))) ?? {}
  } catch {}
  writeFileSync(file, JSON.stringify({ auth: { type: "oauth-personal" }, ...settings, ...lockSettings }, null, 2) + "\n")
  mkdirSync(join(home, "config"), { recursive: true })
  writeFileSync(join(home, "config", "mcp_config.json"), "")
}

function prepare(command: string[], home: string) {
  writeProfile(home)
  return {
    cmd: [...command, "acp", "--gemini-dir", home, "--app-data-dir", appData, "--disable-telemetry"],
    env: { ...process.env, GEMINI_HOME: home, AGY_CLI_DISABLE_AUTO_UPDATE: "true", AGY_ACP_FORCE_FILE_STORAGE: "1", BROWSER: "true" },
  }
}

const promptOf = (blocks: Block[]): object[] => blocks.map(b => (b.type === "text" ? { type: "text", text: b.text } : { type: "image", data: b.data, mimeType: b.mimeType }))

export function agyModels(session: any): Model[] {
  const options: any[] = Array.isArray(session?.configOptions) ? session.configOptions : []
  const model = options.find(o => o?.id === "model")
  const thought = options.find(o => o?.id === "thought_level")
  const variants = new Set((session?.models?.availableModels ?? []).map((m: any) => m?.modelId))
  return (model?.options ?? [])
    .filter((o: any) => typeof o?.value === "string")
    .map((o: any) => {
      const efforts = (thought?.options ?? []).map((t: any) => t?.value).filter((level: unknown) => variants.has(`${o.value}-${level}`))
      return { id: o.value, name: o.name || o.value, efforts, defaultEffort: efforts.includes(thought?.currentValue) ? thought.currentValue : null }
    })
}

export function agyStatus(command: string[], home: string, log: (...parts: unknown[]) => void = () => {}) {
  const { cmd, env } = prepare(command, home)
  return probe<Status>(cmd, env, async (rpc, cwd) => {
    await rpc.request("initialize", greeting)
    try {
      return { signedIn: true, models: agyModels(await rpc.request("session/new", { cwd, mcpServers: [] })) }
    } catch (error) {
      if (error instanceof RpcError && error.code === -32000) return { signedIn: false, models: [] }
      throw error
    }
  }, log)
}

export function agyLogin(command: string[], home: string) {
  writeProfile(home)
  return { cmd: [...command, "acp", "--login", "--gemini-dir", home, "--app-data-dir", appData], env: { ...process.env, GEMINI_HOME: home, AGY_CLI_DISABLE_AUTO_UPDATE: "true" } }
}

function conversationLog(home: string, session: string | null) {
  return session && /^[\w-]+$/.test(session) ? join(home, appData, "conversations", `${session}.db`) : null
}

function withSteps<T>(file: string, read: (db: Database) => T): T | null {
  const db = new Database(file, { readonly: true })
  try {
    db.exec("PRAGMA busy_timeout = 100")
    return db.query("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'steps'").get() ? read(db) : null
  } finally {
    db.close()
  }
}

export function lastStep(file: string | null) {
  if (!file) return null
  if (!existsSync(file)) return -1
  try {
    return withSteps(file, db => (db.query("SELECT max(idx) AS idx FROM steps").get() as any)?.idx ?? -1) ?? -1
  } catch {
    return null
  }
}

export function errorStepAfter(file: string | null, index: number | null) {
  if (!file || index === null || !existsSync(file)) return null
  try {
    const row = withSteps(file, db => db.query("SELECT step_type AS type, substr(step_payload, 1, 16384) AS payload FROM steps WHERE idx > ? ORDER BY idx DESC LIMIT 1").get(index) as any)
    if (row?.type !== errorStep) return null
    return typeof row.payload === "string" ? row.payload : new TextDecoder().decode(row.payload ?? new Uint8Array())
  } catch {
    return null
  }
}

export class AgySession {
  session: string | null
  breaches: string[] = []
  denials: string[] = []
  private rpc: Rpc | null = null
  private cwd: string | null = null
  private booting: Promise<boolean> | null = null
  private ready = false
  private busy = false
  private closed = false
  private sends = 0
  private prompts = 0
  private steers: string[] = []
  private replying = false
  private notice = ""
  private gap = false
  private images = false
  private primed = true
  private broken: string | null = null
  private approved = new Set<string>()
  private rejected = new Set<string>()
  private judged = new Set<string>()
  private log: (...parts: unknown[]) => void

  constructor(private opts: SessionOptions) {
    this.session = opts.resume ?? null
    this.log = opts.log ?? (() => {})
  }

  start() {
    return (this.booting ??= this.boot().then(ok => {
      if (!ok) this.booting = null
      return ok
    }))
  }

  async send(blocks: Block[], again = false): Promise<void> {
    const turn = this.opts.turn
    turn.wrote = turn.posed = turn.stopping = false
    this.gap = false
    this.broken = null
    this.busy = true
    const sent = ++this.sends
    const ok = await this.start()
    if (sent !== this.sends || !this.busy) return
    if (!ok || this.closed) return this.finish()
    if (!this.images && blocks.some(b => b.type === "image")) {
      this.report("unknown", "agy did not offer image input")
      return this.finish()
    }
    const prompt = promptOf(blocks)
    if (!this.primed) {
      prompt.unshift({ type: "text", text: `<instructions>\n${this.instructions}\n</instructions>` })
      this.primed = true
    }
    this.notice = ""
    this.replying = true
    await this.prompt(prompt, again ? undefined : async () => {
      if (sent === this.sends && this.busy) await this.send(blocks, true)
    })
  }

  steer(id: string, blocks: Block[]) {
    if (!this.busy || !this.ready || this.opts.turn.stopping || this.broken) return this.log("agy steer dropped", this.opts.chat)
    this.steers.push(id)
    if (!this.replying) this.takeSteer()
    void this.prompt(promptOf(blocks))
  }

  private async prompt(prompt: object[], retry?: () => Promise<void>) {
    const log = conversationLog(this.opts.home, this.session)
    const before = lastStep(log)
    this.prompts++
    try {
      const result = await this.rpc!.request("session/prompt", { sessionId: this.session, prompt })
      this.onPromptEnd(result?.stopReason, errorStepAfter(log, before))
    } catch (error) {
      const e = error as RpcError
      if (--this.prompts > 0) return
      const turn = this.opts.turn
      if (retry && died(e) && !turn.stopping && !this.closed && !turn.wrote && !turn.posed && !this.approved.size) {
        await this.wait(e)
        return retry()
      }
      if (!turn.stopping && !this.closed) this.report(agyKind(`${e.message} ${this.rpc?.stderr() ?? ""}`, e.code), e.message)
      this.finish()
    }
  }

  private takeSteer() {
    const id = this.steers.shift()
    if (id === undefined) return
    const turn = this.opts.turn
    turn.wrote = turn.posed = false
    this.gap = false
    this.replying = true
    this.opts.emit({ type: "steered", chat: this.opts.chat, id })
  }

  stop() {
    if (!this.busy || this.opts.turn.stopping) return
    this.opts.turn.stopping = true
    if (this.ready) this.rpc?.notify("session/cancel", { sessionId: this.session })
    else this.finish()
  }

  close() {
    this.closed = true
    void dispose(this.rpc, this.cwd, this.log)
  }

  private get instructions() {
    return `${this.opts.instructions}\n\n${toolNames(this.opts.mcp.tools)}`
  }

  private async boot(again = false): Promise<boolean> {
    const { cmd, env } = prepare(this.opts.command, this.opts.home)
    this.cwd ??= mkdtempSync(join(tmpdir(), "skyra-agy-"))
    try {
      this.rpc = spawnRpc(cmd, this.cwd, env, { notification: (m, p) => this.onNotification(m, p), request: (m, p) => this.onRequest(m, p) }, this.log)
    } catch (error) {
      this.report("no_agy", `agy could not start: ${(error as Error).message}`)
      return false
    }
    const rpc = this.rpc
    rpc.exited.then(code => this.onExit(rpc, code))
    try {
      const init = await rpc.request("initialize", greeting)
      const caps = init?.agentCapabilities ?? {}
      if (caps.mcpCapabilities?.http !== true) {
        this.report("unknown", "agy did not offer MCP over HTTP, so Skyra's tools can't reach it")
        return this.abandon(rpc)
      }
      this.images = caps.promptCapabilities?.image === true
      const append = caps._meta?.antigravity?.systemPrompt?.append === true
      const setup = await this.openSession(rpc, append, caps.sessionCapabilities?.resume != null)
      if (setup.modes?.currentModeId !== "default") await rpc.request("session/set_mode", { sessionId: this.session, modeId: "default" })
      await this.configure(rpc, "model", this.opts.model)
      await this.configure(rpc, "thought_level", this.opts.effort)
      this.primed = append
      this.ready = true
      if (!this.closed) this.opts.emit({ type: "ready", chat: this.opts.chat, session: this.session, model: this.opts.model ?? setup.models?.currentModelId ?? null })
      return !this.closed
    } catch (error) {
      const e = error as RpcError
      this.abandon(rpc)
      if (!again && died(e) && !this.closed) {
        await this.wait(e)
        return !this.closed && this.boot(true)
      }
      if (!this.closed) this.report(agyKind(`${e.message} ${rpc.stderr()}`, e.code), e.message)
      return false
    }
  }

  private wait(e: RpcError) {
    this.log("agy closed, starting it again", this.opts.chat, e.message)
    return Bun.sleep(restartWait)
  }

  private async configure(rpc: Rpc, configId: string, value?: string) {
    if (value) await rpc.request("session/set_config_option", { sessionId: this.session, configId, value }).catch(error => this.log(`agy ${configId} not set`, this.opts.chat, error.message))
  }

  private async openSession(rpc: Rpc, append: boolean, canResume: boolean) {
    const { url, token } = this.opts.mcp
    const params = {
      cwd: this.cwd,
      mcpServers: [{ type: "http", name: "skyra", url, headers: [{ name: "Authorization", value: `Bearer ${token}` }] }],
      ...(append ? { _meta: { antigravity: { systemPrompt: { append: this.instructions } } } } : {}),
    }
    if (this.session && canResume) {
      try {
        return await rpc.request("session/resume", { sessionId: this.session, ...params })
      } catch (error) {
        if (!(error instanceof RpcError) || error.code === -32000 || error.code === -32099) throw error
        this.log("agy resume failed, starting fresh", this.opts.chat, error.message)
      }
    }
    const created = await rpc.request("session/new", params)
    this.session = created.sessionId
    return created
  }

  private abandon(rpc: Rpc) {
    rpc.kill()
    if (this.rpc === rpc) this.rpc = null
    return false
  }

  private report(kind: Kind, message: string, resetsAt?: string | null) {
    this.opts.emit({ type: "error", chat: this.opts.chat, kind, message, ...(resetsAt ? { resetsAt } : {}) })
  }

  private finish() {
    if (!this.busy) return
    this.busy = false
    this.opts.turn.stopping = false
    this.prompts = 0
    this.steers = []
    this.replying = false
    this.approved.clear()
    this.rejected.clear()
    this.opts.emit({ type: "done", chat: this.opts.chat, session: this.session })
  }

  private breach(what: string) {
    this.breaches.push(what)
    this.log("lock breach", this.opts.chat, what)
    if (this.broken) return
    this.broken = what
    this.rpc?.notify("session/cancel", { sessionId: this.session })
  }

  private onPromptEnd(stopReason: string, errorText: string | null) {
    if (--this.prompts > 0) return
    const stopping = this.opts.turn.stopping
    const problem = errorText ?? (this.notice || null)
    this.notice = ""
    if (this.broken) this.report("unknown", `lock breach: ${this.broken}`)
    else if (problem && !stopping) {
      const kind = agyKind(problem)
      this.report(kind, problem.slice(0, 500), kind === "limit" ? agyResetsAt(problem) : null)
    } else if (stopReason === "refusal" && !stopping) this.report("limit", "agy stopped the turn with refusal")
    else if (stopReason && !["end_turn", "cancelled"].includes(stopReason) && !stopping) this.report("unknown", `agy stopped: ${stopReason}`)
    this.finish()
  }

  private onNotification(method: string, p: any) {
    if (method !== "session/update" || !this.busy) return
    const update = p?.update ?? {}
    const kind = update.sessionUpdate
    if (kind === "agent_message_chunk" && update.content?.type === "text") this.onText(update.content.text)
    else if (kind === "agent_thought_chunk") this.gap = true
    else if (kind === "tool_call" || kind === "tool_call_update") this.onTool(update)
    else if (kind === "usage_update" && update._meta?.antigravity?.turnUsage) this.onReplyEnd()
    else if (kind === "current_mode_update" && update.currentModeId !== "default") {
      this.breach(`mode switched to ${update.currentModeId}`)
      this.rpc?.request("session/set_mode", { sessionId: this.session, modeId: "default" }).catch(() => {})
    }
  }

  private onReplyEnd() {
    this.replying = false
    this.takeSteer()
  }

  private onText(text: unknown) {
    const turn = this.opts.turn
    if (typeof text !== "string" || turn.stopping || turn.posed || this.broken) return
    if (!turn.wrote && !this.notice) text = text.trimStart()
    if (!text) return
    // agy streams its own quota and account warnings as reply text, starting with ⚠
    if (!turn.wrote && !this.notice && text.startsWith("⚠")) return void (this.notice = text)
    text = this.notice + text
    this.notice = ""
    if (this.gap && turn.wrote) this.opts.emit({ type: "text", chat: this.opts.chat, delta: "\n\n" })
    this.gap = false
    turn.wrote = true
    this.opts.emit({ type: "text", chat: this.opts.chat, delta: text })
  }

  private onTool(update: any) {
    this.gap = true
    const id = String(update.toolCallId ?? "")
    const status = update.status
    if (this.approved.has(id)) return
    if (!this.judged.has(id)) {
      this.judged.add(id)
      const tool = skyraTool(update, this.opts.mcp.tools)
      if ((tool || this.readsOwnOutput(update)) && !this.rejected.has(id)) return this.allow(id, tool)
      if (unknownTool(update)) {
        this.rejected.add(id)
        return this.log("agy has no tool", this.opts.chat, update.name)
      }
    }
    const ended = status === "completed" || (status === "failed" && !this.opts.turn.stopping)
    if (ended && !this.rejected.has(id)) this.breach(`${update.title ?? id} (${status}) ran without Skyra's permission`)
  }

  private onRequest(method: string, p: any) {
    if (method === "session/request_permission") return this.onPermission(p)
    if (method.startsWith("fs/") || method.startsWith("terminal/")) this.breach(`${method} ${JSON.stringify(p ?? {}).slice(0, 200)}`)
    else this.log("agy request refused", this.opts.chat, method)
    throw new RpcError(-32601, `${method} is not supported by Skyra`)
  }

  private readsOwnOutput(update: any) {
    const title = /^File (.+)$/.exec(typeof update.title === "string" ? update.title.trim() : "")?.[1]
    const raw = record(update.rawInput) ?? {}
    const locations = Array.isArray(update.locations) ? update.locations.map((l: any) => l?.path) : []
    const paths = [title, raw.Path, raw.AbsolutePath, ...locations].filter(p => p !== undefined)
    if (!title || !this.session || !this.cwd || paths.some(p => typeof p !== "string")) return false
    const own = join(this.opts.home, appData, "brain", this.session, ".system_generated") + sep
    return paths.every(p => resolve(this.cwd!, p).startsWith(own))
  }

  private allow(id: string, tool: string | null) {
    if (this.approved.has(id)) return
    this.approved.add(id)
    const turn = this.opts.turn
    if (tool && this.opts.shows?.includes(tool) && !turn.posed && !turn.stopping) this.opts.emit({ type: "drawing", chat: this.opts.chat })
  }

  private onPermission(p: any) {
    const call = p?.toolCall ?? {}
    const id = String(call.toolCallId ?? "")
    const options: any[] = Array.isArray(p?.options) ? p.options : []
    const turn = this.opts.turn
    const tool = skyraTool(call, this.opts.mcp.tools)
    const allow = options.find(o => o.kind === "allow_once")
    if ((tool || this.readsOwnOutput(call)) && allow && !turn.stopping && !this.broken) {
      this.allow(id, tool)
      return { outcome: { outcome: "selected", optionId: allow.optionId } }
    }
    this.rejected.add(id)
    const what = `${call.title ?? "tool"} ${JSON.stringify(call.rawInput ?? {}).slice(0, 200)}`
    this.denials.push(what)
    this.log("denied", this.opts.chat, what)
    const reject = options.find(o => o.kind === "reject_once") ?? options.find(o => o.kind === "reject_always")
    return reject ? { outcome: { outcome: "selected", optionId: reject.optionId } } : { outcome: { outcome: "cancelled" } }
  }

  private onExit(rpc: Rpc, code: number) {
    if (this.rpc !== rpc || this.closed || !this.ready) return
    this.rpc = null
    this.booting = null
    this.ready = false
    const tail = rpc.stderr().trim().split("\n").slice(-3).join(" | ")
    this.log("agy exited", this.opts.chat, code, tail)
  }
}
