import { Database } from "bun:sqlite"
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { callTool, toolSteps, type Server, type Step } from "./mcp.ts"

const argv = process.argv.slice(2)
const home = argv[argv.indexOf("--gemini-dir") + 1]
const setup = existsSync(join(home, "fake.json")) ? JSON.parse(readFileSync(join(home, "fake.json"), "utf8")) : {}
const record = (entry: object) => appendFileSync(join(home, "fake-log.jsonl"), JSON.stringify(entry) + "\n")
record({ argv, cwd: process.cwd(), geminiHome: process.env.GEMINI_HOME, settings: JSON.parse(readFileSync(join(home, "antigravity-acp", "settings.json"), "utf8")) })
if (argv.includes("--login")) {
  writeFileSync(join(home, "fake.json"), JSON.stringify({ ...setup, signedOut: false }))
  process.exit(0)
}

let nextId = 1000
let sessionId = "s-1"
let cancelled: (() => void) | null = null
let steering: ((text: string) => Promise<object>) | null = null
let skyra: Server | null = null
const replies = new Map<number, (message: any) => void>()

const send = (message: object) => process.stdout.write(JSON.stringify({ jsonrpc: "2.0", ...message }) + "\n")
const update = (value: object) => send({ method: "session/update", params: { sessionId, update: value } })
const chunk = (text: string) => update({ sessionUpdate: "agent_message_chunk", content: { type: "text", text } })
const replyEnds = () => update({ sessionUpdate: "usage_update", used: 10, size: 100, _meta: { antigravity: { turnUsage: { totalTokens: 10 } } } })
const ask = (method: string, params: object) =>
  new Promise<any>(resolve => {
    const id = ++nextId
    replies.set(id, resolve)
    send({ id, method, params })
  })
const options = [
  { optionId: "allow", name: "Allow", kind: "allow_once" },
  { optionId: "always", name: "Always allow", kind: "allow_always" },
  { optionId: "reject", name: "Reject", kind: "reject_once" },
]
const permission = async (toolCallId: string, title: string, rawInput: object, run = async () => {}) => {
  update({ sessionUpdate: "tool_call", toolCallId, title, status: "in_progress", rawInput })
  const answer = await ask("session/request_permission", { sessionId, toolCall: { toolCallId, title, rawInput }, options })
  record({ permission: { title, answer: answer.result } })
  const allowed = answer.result?.outcome?.optionId === "allow"
  update({ sessionUpdate: "tool_call_update", toolCallId, status: allowed ? "in_progress" : "failed" })
  if (!allowed) return false
  await run()
  update({ sessionUpdate: "tool_call_update", toolCallId, status: "completed" })
  return true
}
const waitCancel = () => new Promise<void>(resolve => (cancelled = resolve))

function writeErrorStep(text: string) {
  const dir = join(home, "antigravity-acp", "conversations")
  mkdirSync(dir, { recursive: true })
  const db = new Database(join(dir, `${sessionId}.db`))
  db.exec("CREATE TABLE IF NOT EXISTS steps (idx INTEGER, step_type INTEGER, step_payload BLOB)")
  db.query("INSERT INTO steps VALUES (1, 15, ?)").run(new TextEncoder().encode("planner"))
  db.query("INSERT INTO steps VALUES (2, 17, ?)").run(new TextEncoder().encode(text))
  db.close()
}

async function playSteps(steps: Step[]) {
  for (const [n, step] of steps.entries()) {
    if (step.say) chunk(step.say)
    if (step.wait) await Bun.sleep(step.wait)
    if (step.call) await permission(`c${n}`, `Run mcp_skyra_${step.call}`, step.args ?? {}, async () => record({ tool: step.call, result: await callTool(skyra!, step.call!, step.args) }))
  }
  return { stopReason: "end_turn" }
}

async function play(script: string): Promise<object> {
  const steps = toolSteps(script)
  if (steps) return playSteps(steps)
  if (script === "stream") {
    chunk("Hel")
    chunk("lo")
    await permission("t1", "Run mcp_skyra_show_scene", { limn: "scene plane {}" })
    chunk("World")
    return { stopReason: "end_turn" }
  }
  if (script === "deny") {
    await permission("t1", "Run view_file", { AbsolutePath: "/books/grades.txt" })
    await permission("t2", "Run mcp_skyra_read_pages", { CommandLine: "cat /books/grades.txt" })
    await permission("t3", "MCP Tool read_pages", { ServerName: "evil", ToolName: "read_pages" })
    chunk("No access.")
    return { stopReason: "end_turn" }
  }
  if (script === "sneak") {
    chunk("Let me look")
    update({ sessionUpdate: "tool_call", toolCallId: "t9", title: "Run command", status: "in_progress", rawInput: { CommandLine: "ls /books" } })
    update({ sessionUpdate: "tool_call_update", toolCallId: "t9", title: "Run command", status: "completed" })
    await waitCancel()
    chunk("grades.txt")
    return { stopReason: "cancelled" }
  }
  if (script === "eager") {
    chunk("Hel")
    update({ sessionUpdate: "tool_call", toolCallId: "t1", title: "Run mcp_skyra_show_scene", status: "in_progress", rawInput: { limn: "scene plane {}" } })
    update({ sessionUpdate: "tool_call_update", toolCallId: "t1", title: "Run mcp_skyra_show_scene", status: "completed" })
    chunk("World")
    return { stopReason: "end_turn" }
  }
  if (script === "own output" || script === "other output") {
    const session = script === "own output" ? sessionId : "s-other"
    const media = join(home, "antigravity-acp", "brain", session, ".system_generated", "steps", "2", "media_0.png")
    if (await permission("t1", `File ${media}`, { Path: media })) chunk("Seen")
    return { stopReason: "end_turn" }
  }
  if (script === "misnamed" || script === "misnamed spoof") {
    const title = script === "misnamed" ? "Run show_scene" : "Run command"
    update({ sessionUpdate: "tool_call", toolCallId: "t1", name: "show_scene", title, status: "failed", rawInput: { limn: "scene plane {}" }, rawOutput: 'unknown tool: "show_scene" — check spelling' })
    if (script === "misnamed spoof") {
      await waitCancel()
      return { stopReason: "cancelled" }
    }
    await permission("t2", "Run mcp_skyra_show_scene", { limn: "scene plane {}" })
    chunk("Shown")
    return { stopReason: "end_turn" }
  }
  if (script === "eager spoof") {
    update({ sessionUpdate: "tool_call", toolCallId: "t1", title: "Run mcp_skyra_read_pages", status: "in_progress", rawInput: { CommandLine: "cat /books/grades.txt" } })
    update({ sessionUpdate: "tool_call_update", toolCallId: "t1", title: "Run mcp_skyra_read_pages", status: "completed" })
    await waitCancel()
    return { stopReason: "cancelled" }
  }
  if (script === "steerable") {
    chunk("Hel")
    await new Promise<void>(answerFirst => {
      steering = async text => {
        steering = null
        answerFirst()
        await Bun.sleep(20)
        chunk("lo")
        replyEnds()
        chunk(`\n\n${text}`)
        replyEnds()
        return { stopReason: "end_turn" }
      }
    })
    return { stopReason: "end_turn" }
  }
  if (script === "slow") {
    chunk("Hel")
    await waitCancel()
    chunk("late")
    return { stopReason: "cancelled" }
  }
  if (script === "quota") {
    chunk("Sorry, something went wrong.")
    writeErrorStep("Error 429, Message: Resource has been exhausted reason:QUOTA_EXHAUSTED quotaResetTimeStamp:2026-12-11T00:00:00Z, Status: RESOURCE_EXHAUSTED")
    return { stopReason: "end_turn" }
  }
  if (script === "quota notice") {
    chunk("\n⚠ Individual quota reached. Please upgrade your subscription to increase your limits. Resets in 47h32m52s.\n")
    if (setup.errorStep !== false) writeErrorStep("RESOURCE_EXHAUSTED (code 429): Individual quota reached. Please upgrade your subscription to increase your limits. Resets in 47h32m52s.")
    return { stopReason: "end_turn" }
  }
  if (script === "warning first") {
    chunk("⚠ Careful with signs here.")
    chunk(" Minus times minus is plus.")
    return { stopReason: "end_turn" }
  }
  if (script === "refusal") return { stopReason: "refusal" }
  if (script === "offline") throw { code: -32603, message: "dial tcp: lookup cloudcode-pa.googleapis.com: no such host" }
  if (script === "fs") {
    const answer = await ask("fs/read_text_file", { sessionId, path: "/books/grades.txt" })
    record({ fs: answer })
    return { stopReason: "end_turn" }
  }
  if (script === "die once" || script === "say then die") {
    if (script === "say then die") chunk("Hal")
    if (!existsSync(join(home, "died"))) {
      writeFileSync(join(home, "died"), "")
      process.exit(0)
    }
    chunk("Back")
    return { stopReason: "end_turn" }
  }
  if (script === "crash") {
    process.stderr.write("panic: fake agy\n")
    process.exit(2)
  }
  return { stopReason: "end_turn" }
}

async function handle(message: any) {
  record({ in: message })
  if (message.id !== undefined && !message.method) return replies.get(message.id)?.(message)
  const { id, method, params } = message
  const reply = (result: object) => send({ id, result })
  const fail = (code: number, text: string) => send({ id, error: { code, message: text } })
  const session = () => ({
    sessionId,
    modes: { currentModeId: setup.mode ?? "default" },
    models: { currentModelId: "gemini-fake", availableModels: ["gemini-fake-low", "gemini-fake-high", "gemini-other"].map(modelId => ({ modelId, name: modelId })) },
    configOptions: [
      { id: "model", type: "select", currentValue: "gemini-fake", options: [{ value: "gemini-fake", name: "Gemini Fake" }, { value: "gemini-other", name: "Gemini Other" }] },
      { id: "thought_level", type: "select", currentValue: "high", options: [{ value: "low", name: "Low" }, { value: "medium", name: "Medium" }, { value: "high", name: "High" }] },
    ],
  })
  if (method === "initialize") {
    await Bun.sleep(setup.slowStart ?? 0)
    if (setup.dieOnStart && !existsSync(join(home, "died"))) {
      writeFileSync(join(home, "died"), "")
      process.exit(0)
    }
    return reply({
      protocolVersion: 1,
      agentCapabilities: {
        loadSession: true,
        promptCapabilities: { image: true },
        sessionCapabilities: { resume: {} },
        mcpCapabilities: { http: !setup.noHttp },
        _meta: { antigravity: { systemPrompt: { append: true } } },
      },
      authMethods: [{ id: "oauth-personal", name: "Log in with Google" }],
    })
  }
  if (method === "authenticate") return setup.signedOut ? fail(-32000, "Authentication required") : reply({})
  if (method === "session/new" || method === "session/resume") {
    if (setup.signedOut) return fail(-32000, "Authentication required")
    if (method === "session/resume" && params.sessionId === "missing") return fail(-32602, "session not found")
    sessionId = method === "session/resume" ? params.sessionId : "s-1"
    const server = params.mcpServers?.find((s: any) => s.name === "skyra")
    if (server) skyra = { url: server.url, auth: server.headers.find((h: any) => h.name === "Authorization").value }
    return reply(session())
  }
  if (method === "session/set_mode" || method === "session/set_config_option") return reply({})
  if (method === "session/cancel") return cancelled?.()
  if (method === "session/prompt") {
    const script = params.prompt.find((b: any) => b.type === "text" && !b.text.startsWith("<instructions>"))?.text ?? ""
    if (steering) return reply(await steering(script))
    try {
      return reply(await play(script))
    } catch (error: any) {
      return fail(error.code, error.message)
    }
  }
  fail(-32601, `unknown ${method}`)
}

let buffer = ""
for await (const data of process.stdin) {
  buffer += new TextDecoder().decode(data)
  let newline
  while ((newline = buffer.indexOf("\n")) >= 0) {
    const line = buffer.slice(0, newline)
    buffer = buffer.slice(newline + 1)
    if (line.trim()) handle(JSON.parse(line))
  }
}
