import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { codexKind, codexResetsAt, type Kind } from "./errors.ts"
import { probe, RpcError, spawnRpc, type Rpc } from "./rpc.ts"
import { lockRefusal, type Block, type Model, type SessionOptions, type Status } from "./types.ts"

export const codexConfig = `default_permissions = "skyra"
web_search = "disabled"
include_environment_context = false
include_apps_instructions = false
check_for_update_on_startup = false

[permissions.skyra.filesystem]
":root" = "deny"

[permissions.skyra.network]
enabled = false

[features]
shell_tool = false
unified_exec = false
view_image = false
sleep_tool = false
apps = false
plugins = false
hooks = false
memories = false
browser_use = false
computer_use = false
in_app_browser = false
image_generation = false
tool_suggest = false
code_mode_host = false
shell_snapshot = false

[agents]
enabled = false

[analytics]
enabled = false
`

const lock = { permissions: "skyra", approvalPolicy: "untrusted" }
const greeting = { clientInfo: { name: "skyra", title: "Skyra", version: "0.1" }, capabilities: { experimentalApi: true } }
const harmless = new Set(["userMessage", "agentMessage", "reasoning", "plan", "contextCompaction"])

const needsSignIn = (account: any) => !account?.account && !!account?.requiresOpenaiAuth

function prepare(command: string[], home: string) {
  mkdirSync(home, { recursive: true })
  writeFileSync(join(home, "config.toml"), codexConfig)
  return { cmd: [...command, "app-server"], env: { ...process.env, CODEX_HOME: home } }
}

export function codexModels(list: any): Model[] {
  return (list?.data ?? [])
    .filter((m: any) => !m.hidden && typeof m.model === "string")
    .map((m: any) => ({
      id: m.model,
      name: m.displayName || m.model,
      efforts: (m.supportedReasoningEfforts ?? []).map((e: any) => e.reasoningEffort),
      defaultEffort: m.defaultReasoningEffort ?? null,
    }))
}

export function codexStatus(command: string[], home: string, log: (...parts: unknown[]) => void = () => {}) {
  const { cmd, env } = prepare(command, home)
  return probe<Status>(cmd, env, async rpc => {
    await rpc.request("initialize", greeting)
    rpc.notify("initialized")
    if (needsSignIn(await rpc.request("account/read", {}))) return { signedIn: false, models: [] }
    return { signedIn: true, models: codexModels(await rpc.request("model/list", { limit: 100 }).catch(() => null)) }
  }, log)
}

export function codexLogin(command: string[], home: string) {
  return { cmd: [...command, "login"], env: prepare(command, home).env }
}

const inputOf = (blocks: Block[]) => blocks.map(block => (block.type === "text" ? { type: "text", text: block.text } : { type: "image", url: `data:${block.mimeType};base64,${block.data}` }))

function describe(item: any) {
  const what = item.command ?? item.tool ?? item.query ?? item.path ?? ""
  return `${item.type}${what ? ` ${String(what).slice(0, 200)}` : ""}`
}

export class CodexSession {
  thread: string | null
  breaches: string[] = []
  denials: string[] = []
  private rpc: Rpc | null = null
  private cwd: string | null = null
  private booting: Promise<boolean> | null = null
  private turnId: string | null = null
  private item: string | null = null
  private steers = new Set<string>()
  private busy = false
  private ready = false
  private closed = false
  private sends = 0
  private warnings: string[] = []
  private failure: { info: unknown; message: string } | null = null
  private broken: string | null = null
  private lostConnection = false
  private resetsAt: string | null = null
  private log: (...parts: unknown[]) => void

  constructor(private opts: SessionOptions) {
    this.thread = opts.resume ?? null
    this.log = opts.log ?? (() => {})
  }

  start() {
    return (this.booting ??= this.boot().then(ok => {
      if (!ok) this.booting = null
      return ok
    }))
  }

  async send(blocks: Block[]) {
    const turn = this.opts.turn
    turn.wrote = turn.posed = turn.stopping = false
    this.item = this.failure = this.broken = this.turnId = null
    this.steers.clear()
    this.lostConnection = false
    this.busy = true
    const sent = ++this.sends
    const ok = await this.start()
    if (sent !== this.sends || !this.busy) return
    if (!ok || this.closed) return this.finish()
    try {
      const { turn: started } = await this.rpc!.request("turn/start", {
        threadId: this.thread,
        input: inputOf(blocks),
        environments: [],
        ...lock,
        ...(this.opts.model ? { model: this.opts.model } : {}),
        ...(this.opts.effort ? { effort: this.opts.effort } : {}),
      })
      this.turnId = started.id
      if (turn.stopping) this.interrupt()
    } catch (error) {
      this.report(codexKind(null, (error as Error).message), (error as Error).message)
      this.finish()
    }
  }

  steer(id: string, blocks: Block[]) {
    if (!this.busy || !this.turnId || this.opts.turn.stopping) return this.log("codex steer dropped", this.opts.chat)
    this.steers.add(id)
    this.rpc!.request("turn/steer", { threadId: this.thread, expectedTurnId: this.turnId, clientUserMessageId: id, input: inputOf(blocks) }).catch(error => {
      this.steers.delete(id)
      this.log("codex steer failed", this.opts.chat, error.message)
    })
  }

  stop() {
    if (!this.busy || this.opts.turn.stopping) return
    this.opts.turn.stopping = true
    if (this.ready) this.interrupt()
    else this.finish()
  }

  close() {
    this.closed = true
    this.rpc?.kill()
    if (this.cwd) rmSync(this.cwd, { recursive: true, force: true })
  }

  private async boot() {
    const { cmd, env } = prepare(this.opts.command, this.opts.home)
    this.cwd ??= mkdtempSync(join(tmpdir(), "skyra-codex-"))
    this.warnings = []
    try {
      this.rpc = spawnRpc(cmd, this.cwd, env, { notification: (m, p) => this.onNotification(m, p), request: (m, p) => this.onRequest(m, p) }, this.log)
    } catch (error) {
      this.report("no_codex", `codex could not start: ${(error as Error).message}`)
      return false
    }
    const rpc = this.rpc
    rpc.exited.then(code => this.onExit(rpc, code))
    try {
      await rpc.request("initialize", greeting)
      rpc.notify("initialized")
      if (needsSignIn(await rpc.request("account/read", {}))) {
        this.report("signed_out", "codex account/read says not signed in")
        return this.abandon(rpc)
      }
      const started = await this.openThread(rpc)
      const problem = this.lockProblem(started)
      if (problem) {
        this.report("unknown", `codex lock refused: ${problem}`)
        return this.abandon(rpc)
      }
      this.thread = started.thread.id
      this.ready = true
      if (!this.closed) this.opts.emit({ type: "ready", chat: this.opts.chat, session: this.thread, model: started.model ?? this.opts.model ?? null })
      return !this.closed
    } catch (error) {
      if (!this.closed) this.report(codexKind(null, `${(error as Error).message} ${rpc.stderr()}`), (error as Error).message)
      return this.abandon(rpc)
    }
  }

  private async openThread(rpc: Rpc) {
    const { url, token, tools } = this.opts.mcp
    const params = {
      cwd: this.cwd,
      ...lock,
      developerInstructions: this.opts.instructions,
      ...(this.opts.model ? { model: this.opts.model } : {}),
      config: {
        "mcp_servers.skyra": { url, http_headers: { Authorization: `Bearer ${token}` }, tool_timeout_sec: 120, default_tools_approval_mode: "approve", enabled_tools: tools, omit_tools_from: ["code_mode", "deferred"] },
      },
    }
    if (this.thread) {
      try {
        return await rpc.request("thread/resume", { threadId: this.thread, ...params })
      } catch (error) {
        if (!(error instanceof RpcError) || error.code === -32099) throw error
        this.log("codex resume failed, starting fresh", this.opts.chat, error.message)
      }
    }
    return rpc.request("thread/start", { ...params, environments: [] })
  }

  private lockProblem(started: any) {
    if (this.warnings.length) return this.warnings.join(" | ")
    if (started?.activePermissionProfile?.id !== "skyra") return `active permission profile is ${started?.activePermissionProfile?.id}`
    return null
  }

  private abandon(rpc: Rpc) {
    rpc.kill()
    if (this.rpc === rpc) this.rpc = null
    return false
  }

  private interrupt() {
    if (this.turnId) this.rpc?.request("turn/interrupt", { threadId: this.thread, turnId: this.turnId }).catch(error => this.log("codex interrupt failed", this.opts.chat, error.message))
  }

  private report(kind: Kind, message: string, resetsAt?: string | null) {
    this.opts.emit({ type: "error", chat: this.opts.chat, kind, message, ...(resetsAt ? { resetsAt } : {}) })
  }

  private finish() {
    if (!this.busy) return
    this.busy = false
    this.opts.turn.stopping = false
    this.opts.emit({ type: "done", chat: this.opts.chat, session: this.thread })
  }

  private breach(what: string) {
    this.breaches.push(what)
    this.log("lock breach", this.opts.chat, what)
    this.broken ??= what
    this.interrupt()
  }

  private deny(what: string) {
    this.denials.push(what)
    this.log("denied", this.opts.chat, what)
  }

  private onNotification(method: string, p: any) {
    if (method === "configWarning") {
      this.warnings.push(String(p?.summary ?? "config warning"))
      if (this.thread && this.busy) this.breach(`config warning: ${p?.summary}`)
    } else if (method === "item/agentMessage/delta") this.onDelta(p)
    else if (method === "item/started") this.onItem(p?.item, false)
    else if (method === "item/completed") this.onItem(p?.item, true)
    else if (method === "error") this.onError(p)
    else if (method === "account/rateLimits/updated") this.resetsAt = codexResetsAt(p?.rateLimits) ?? this.resetsAt
    else if (method === "turn/completed") this.onTurnCompleted(p?.turn)
  }

  private onDelta(p: any) {
    const turn = this.opts.turn
    if (!this.busy || turn.stopping || turn.posed || typeof p?.delta !== "string") return
    if (p.itemId !== this.item) {
      if (turn.wrote) this.opts.emit({ type: "text", chat: this.opts.chat, delta: "\n\n" })
      this.item = p.itemId
    }
    turn.wrote = true
    this.opts.emit({ type: "text", chat: this.opts.chat, delta: p.delta })
  }

  private onItem(item: any, completed: boolean) {
    if (item?.type === "userMessage" && this.steers.delete(item.clientId)) return this.onSteered(item.clientId)
    if (!item || harmless.has(item.type)) return
    const { tools } = this.opts.mcp
    if (item.type === "mcpToolCall" && item.server === "skyra" && tools.includes(item.tool)) {
      const turn = this.opts.turn
      if (!completed && this.opts.shows?.includes(item.tool) && !turn.stopping && !turn.posed) this.opts.emit({ type: "drawing", chat: this.opts.chat })
      return
    }
    if (!completed) return this.log("codex attempt", this.opts.chat, describe(item))
    if (item.status !== "declined") this.breach(describe(item))
  }

  private onSteered(id: string) {
    const turn = this.opts.turn
    turn.wrote = turn.posed = false
    this.item = null
    this.opts.emit({ type: "steered", chat: this.opts.chat, id })
  }

  private onError(p: any) {
    const info = p?.error?.codexErrorInfo
    const message = String(p?.error?.message ?? "codex error")
    if (!p?.willRetry) return void (this.failure = { info, message })
    this.log("codex retry", this.opts.chat, message)
    if (codexKind(info, message) === "offline" && this.busy && !this.lostConnection) {
      this.lostConnection = true
      this.report("offline", message)
      this.stop()
    }
  }

  private onTurnCompleted(turn: any) {
    if (!this.busy || (this.turnId && turn?.id && turn.id !== this.turnId)) return
    if (this.broken) this.report("unknown", `lock breach: ${this.broken}`)
    else if (turn?.status === "failed" && !this.opts.turn.stopping && !this.lostConnection) {
      const error = turn.error ?? this.failure
      const message = String(error?.message ?? "codex turn failed")
      let kind = codexKind(error?.codexErrorInfo, message)
      if (kind === "unknown" && this.resetsAt && /limit/i.test(message)) kind = "limit"
      this.report(kind, message, kind === "limit" ? this.resetsAt : null)
    }
    this.finish()
  }

  private onRequest(method: string, p: any) {
    if (method === "item/commandExecution/requestApproval") {
      this.deny(`command ${String(p?.command ?? "").slice(0, 200)}`)
      return { decision: "decline" }
    }
    if (method === "item/fileChange/requestApproval") {
      this.deny("file change")
      return { decision: "decline" }
    }
    if (method === "execCommandApproval" || method === "applyPatchApproval") {
      this.deny(`${method} ${JSON.stringify(p?.command ?? "").slice(0, 200)}`)
      return { decision: { denied: { rejection: lockRefusal } } }
    }
    if (method === "item/permissions/requestApproval") {
      this.deny(`permissions ${JSON.stringify(p?.permissions ?? {}).slice(0, 200)}`)
      return { permissions: {}, scope: "turn" }
    }
    if (method === "mcpServer/elicitation/request") {
      if (p?.serverName === "skyra") return { action: "accept", content: {} }
      this.deny(`elicitation from ${p?.serverName}`)
      return { action: "decline" }
    }
    if (method === "item/tool/requestUserInput") return { answers: {} }
    if (method === "item/tool/call") {
      this.breach(`dynamic tool ${p?.tool}`)
      return { success: false, errorMessage: lockRefusal }
    }
    this.log("codex request refused", this.opts.chat, method)
    throw new RpcError(-32601, `${method} is not supported by Skyra`)
  }

  private onExit(rpc: Rpc, code: number) {
    if (this.rpc !== rpc || this.closed || !this.ready) return
    this.rpc = null
    this.booting = null
    this.ready = false
    const tail = rpc.stderr().trim().split("\n").slice(-3).join(" | ")
    this.log("codex exited", this.opts.chat, code, tail)
    if (!this.busy) return
    this.report(codexKind(null, tail), `codex exited with ${code}${tail ? `: ${tail}` : ""}`)
    this.finish()
  }
}
