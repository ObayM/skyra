import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { callTool, toolSteps, type Server, type Step } from "./mcp.ts"

const home = process.env.CODEX_HOME!
const setup = existsSync(join(home, "fake.json")) ? JSON.parse(readFileSync(join(home, "fake.json"), "utf8")) : {}
const record = (entry: object) => appendFileSync(join(home, "fake-log.jsonl"), JSON.stringify(entry) + "\n")
record({ argv: process.argv.slice(2), cwd: process.cwd() })
if (process.argv[2] === "login") {
  writeFileSync(join(home, "fake.json"), JSON.stringify({ ...setup, signedOut: false }))
  process.exit(0)
}

let nextId = 1000
let threadId = "thread-1"
let turnCount = 0
let active: { id: string; interrupted: () => void } | null = null
let steered: ((params: any) => void) | null = null
let skyra: Server | null = null
const replies = new Map<number, (result: any) => void>()

const send = (message: object) => process.stdout.write(JSON.stringify(message) + "\n")
const notify = (method: string, params: object) => send({ method, params })
const ask = (method: string, params: object) =>
  new Promise<any>(resolve => {
    const id = ++nextId
    replies.set(id, resolve)
    send({ id, method, params })
  })

const delta = (turnId: string, itemId: string, text: string) => notify("item/agentMessage/delta", { threadId, turnId, itemId, delta: text })
const item = (phase: "started" | "completed", turnId: string, value: object) => notify(`item/${phase}`, { threadId, turnId, item: value })
const complete = (turnId: string, status: string, error: object | null = null) => {
  active = null
  notify("turn/completed", { threadId, turn: { id: turnId, status, error, items: [] } })
}
const interrupted = (turnId: string) => new Promise<void>(resolve => (active = { id: turnId, interrupted: resolve }))

async function playSteps(steps: Step[], turnId: string) {
  for (const [n, step] of steps.entries()) {
    if (step.say) delta(turnId, `s${n}`, step.say)
    if (step.wait) await Bun.sleep(step.wait)
    if (!step.call) continue
    const call = { type: "mcpToolCall", id: `m${n}`, server: "skyra", tool: step.call }
    item("started", turnId, { ...call, status: "inProgress" })
    await Bun.sleep(20)
    record({ tool: step.call, result: await callTool(skyra!, step.call, step.args) })
    item("completed", turnId, { ...call, status: "completed" })
  }
  return complete(turnId, "completed")
}

async function play(script: string, turnId: string) {
  notify("turn/started", { threadId, turn: { id: turnId, status: "inProgress" } })
  const steps = toolSteps(script)
  if (steps) return playSteps(steps, turnId)
  if (script === "stream") {
    delta(turnId, "a1", "Hel")
    delta(turnId, "a1", "lo")
    item("started", turnId, { type: "mcpToolCall", id: "m1", server: "skyra", tool: "show_scene", status: "inProgress" })
    item("completed", turnId, { type: "mcpToolCall", id: "m1", server: "skyra", tool: "show_scene", status: "completed" })
    delta(turnId, "a2", "World")
    return complete(turnId, "completed")
  }
  if (script === "steerable") {
    delta(turnId, "a1", "Hel")
    const steer = await new Promise<any>(resolve => (steered = resolve))
    const asked = { type: "userMessage", id: "u2", clientId: steer.clientUserMessageId, content: steer.input }
    item("started", turnId, asked)
    item("completed", turnId, asked)
    delta(turnId, "a2", steer.input[0].text)
    return complete(turnId, "completed")
  }
  if (script === "slow") {
    delta(turnId, "a1", "Hel")
    await interrupted(turnId)
    delta(turnId, "a1", "late")
    return complete(turnId, "interrupted")
  }
  if (script === "limit") {
    notify("account/rateLimits/updated", { rateLimits: { primary: { usedPercent: 100, resetsAt: 2000000000, windowDurationMins: 300 } } })
    const error = { message: "You've hit your usage limit.", codexErrorInfo: "usageLimitExceeded" }
    notify("error", { threadId, turnId, willRetry: false, error })
    return complete(turnId, "failed", error)
  }
  if (script === "unauthorized") return complete(turnId, "failed", { message: "401 Unauthorized", codexErrorInfo: "unauthorized" })
  if (script === "other") return complete(turnId, "failed", { message: "server overloaded", codexErrorInfo: "serverOverloaded" })
  if (script === "offline") {
    notify("error", { threadId, turnId, willRetry: true, error: { message: "stream disconnected before completion", codexErrorInfo: { responseStreamDisconnected: { httpStatusCode: null } } } })
    await interrupted(turnId)
    return complete(turnId, "interrupted")
  }
  if (script === "approval") {
    item("started", turnId, { type: "commandExecution", id: "c1", command: "cat /books/grades.txt", status: "inProgress" })
    const answer = await ask("item/commandExecution/requestApproval", { threadId, turnId, itemId: "c1", command: "cat /books/grades.txt" })
    record({ approval: answer })
    item("completed", turnId, { type: "commandExecution", id: "c1", command: "cat /books/grades.txt", status: answer.decision === "decline" ? "declined" : "completed" })
    const legacy = await ask("execCommandApproval", { conversationId: threadId, callId: "c2", command: ["ls"], cwd: "/" })
    record({ legacy })
    delta(turnId, "a1", "I can't read that.")
    return complete(turnId, "completed")
  }
  if (script === "breach") {
    item("started", turnId, { type: "commandExecution", id: "c1", command: "ls /books", status: "inProgress" })
    item("completed", turnId, { type: "commandExecution", id: "c1", command: "ls /books", status: "completed", exitCode: 0, aggregatedOutput: "grades.txt" })
    delta(turnId, "a1", "Here is the list")
    await interrupted(turnId)
    return complete(turnId, "interrupted")
  }
  if (script === "crash") {
    process.stderr.write("boom: something broke\n")
    process.exit(3)
  }
  return complete(turnId, "completed")
}

function handle(message: any) {
  record({ in: message })
  if (message.id !== undefined && !message.method) return replies.get(message.id)?.(message.result ?? message.error)
  const { id, method, params } = message
  const reply = (result: object) => send({ id, result })
  const fail = (code: number, text: string) => send({ id, error: { code, message: text } })
  if (method === "initialize") return void setTimeout(() => reply({ userAgent: "fake", codexHome: home }), setup.slowStart ?? 0)
  if (method === "initialized") return
  if (method === "account/read") return reply(setup.signedOut ? { account: null, requiresOpenaiAuth: true } : { account: { type: "chatgpt" }, requiresOpenaiAuth: true })
  if (method === "model/list")
    return reply({
      data: [
        { id: "gpt-fake", model: "gpt-fake", displayName: "GPT-Fake", hidden: false, isDefault: true, supportedReasoningEfforts: [{ reasoningEffort: "low" }, { reasoningEffort: "medium" }, { reasoningEffort: "high" }], defaultReasoningEffort: "medium" },
        { id: "gpt-hidden", model: "gpt-hidden", displayName: "Hidden", hidden: true, isDefault: false, supportedReasoningEfforts: [], defaultReasoningEffort: "medium" },
        { id: "gpt-mini", model: "gpt-mini", displayName: "GPT-Mini", hidden: false, isDefault: false, supportedReasoningEfforts: [], defaultReasoningEffort: "none" },
      ],
      nextCursor: null,
    })
  if (method === "thread/start" || method === "thread/resume") {
    if (setup.warning) notify("configWarning", { summary: setup.warning })
    if (method === "thread/resume" && params.threadId === "missing") return fail(-32600, "no rollout found for thread id missing")
    threadId = method === "thread/resume" ? params.threadId : "thread-1"
    const server = params.config?.["mcp_servers.skyra"]
    if (server) skyra = { url: server.url, auth: server.http_headers.Authorization }
    return reply({ thread: { id: threadId, environments: [] }, model: "gpt-fake", activePermissionProfile: { id: setup.profile ?? params.permissions } })
  }
  if (method === "turn/start") {
    if (params.input.some((i: any) => i.text === "die")) process.exit(4)
    const turnId = `turn-${++turnCount}`
    reply({ turn: { id: turnId, status: "inProgress", items: [] } })
    const script = params.input.find((i: any) => i.type === "text")?.text ?? ""
    setTimeout(() => play(script, turnId), 5)
    return
  }
  if (method === "turn/steer") {
    if (!steered || params.expectedTurnId !== `turn-${turnCount}`) return fail(-32600, "no active turn to steer")
    reply({ turnId: params.expectedTurnId })
    const take = steered
    steered = null
    return void setTimeout(() => take(params), 5)
  }
  if (method === "turn/interrupt") {
    reply({})
    if (active?.id === params.turnId) active.interrupted()
    return
  }
  fail(-32601, `unknown ${method}`)
}

let buffer = ""
for await (const chunk of process.stdin) {
  buffer += new TextDecoder().decode(chunk)
  let newline
  while ((newline = buffer.indexOf("\n")) >= 0) {
    const line = buffer.slice(0, newline)
    buffer = buffer.slice(newline + 1)
    if (line.trim()) handle(JSON.parse(line))
  }
}
