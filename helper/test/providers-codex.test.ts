import { afterAll, afterEach, expect, test } from "bun:test"
import { readdirSync, readFileSync, realpathSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { CodexSession, codexConfig } from "../src/providers/codex.ts"
import { collector, fakeCodex, fakeHome, fakeLog, removeTempDirs, sent } from "./fakes/kit.ts"

const sessions: CodexSession[] = []
afterEach(() => sessions.splice(0).forEach(s => s.close()))
afterAll(removeTempDirs)

function open(setup: object = {}, extra: Partial<ConstructorParameters<typeof CodexSession>[0]> = {}) {
  const home = fakeHome("skyra-codex-test-", setup)
  const events = collector()
  const turn = { wrote: false, posed: false, stopping: false }
  const logs: string[] = []
  const session = new CodexSession({
    chat: 7,
    command: fakeCodex,
    home,
    instructions: "Teach.",
    mcp: { url: "http://127.0.0.1:1/mcp", token: "t0k", tools: ["read_pages", "show_scene"] },
    shows: ["show_scene"],
    turn,
    emit: events.emit,
    log: (...parts) => logs.push(parts.join(" ")),
    ...extra,
  })
  sessions.push(session)
  return { home, session, turn, logs, ...events }
}

const say = (text: string) => [{ type: "text" as const, text }]

test("starts with the lock config, an empty cwd and Skyra's MCP server", async () => {
  const { home, session, waitFor } = open()
  expect(await session.start()).toBe(true)
  expect(await waitFor(e => e.type === "ready")).toEqual({ type: "ready", chat: 7, session: "thread-1", model: "gpt-fake" })
  expect(readFileSync(join(home, "config.toml"), "utf8")).toBe(codexConfig)
  const [{ argv, cwd }] = fakeLog(home)
  expect(argv).toEqual(["app-server"])
  expect(cwd.startsWith(join(realpathSync(tmpdir()), "skyra-codex-"))).toBe(true)
  expect(readdirSync(cwd)).toEqual([])
  const [params] = sent(home, "thread/start")
  expect(params.environments).toEqual([])
  expect(params.permissions).toBe("skyra")
  expect(params.approvalPolicy).toBe("untrusted")
  expect(params.developerInstructions).toBe("Teach.")
  expect(params.config["mcp_servers.skyra"]).toEqual({
    url: "http://127.0.0.1:1/mcp",
    http_headers: { Authorization: "Bearer t0k" },
    tool_timeout_sec: 120,
    default_tools_approval_mode: "approve",
    enabled_tools: ["read_pages", "show_scene"],
    omit_tools_from: ["code_mode", "deferred"],
  })
})

test("the config turns off shell, files, web and agents", () => {
  for (const line of ['":root" = "deny"', "shell_tool = false", "unified_exec = false", "view_image = false", 'web_search = "disabled"', "[agents]\nenabled = false", 'default_permissions = "skyra"'])
    expect(codexConfig).toContain(line)
})

test("streams text, a blank line between blocks and a drawing for scenes", async () => {
  const { home, session, events, waitFor } = open()
  await session.send(say("stream"))
  await waitFor(e => e.type === "done")
  expect(events.filter(e => e.type !== "ready").map(e => e.delta ?? e.type)).toEqual(["Hel", "lo", "drawing", "\n\n", "World", "done"])
  expect(events.at(-1)).toEqual({ type: "done", chat: 7, session: "thread-1" })
  const [turn] = sent(home, "turn/start")
  expect(turn.environments).toEqual([])
  expect(turn.permissions).toBe("skyra")
})

test("sends images as data urls", async () => {
  const { home, session, waitFor } = open()
  await session.send([...say("plain"), { type: "image", data: "QUJD", mimeType: "image/png" }])
  await waitFor(e => e.type === "done")
  expect(sent(home, "turn/start")[0].input).toEqual([
    { type: "text", text: "plain" },
    { type: "image", url: "data:image/png;base64,QUJD" },
  ])
})

test("stop interrupts the turn and ends it without an error", async () => {
  const { home, session, waitFor, of, text } = open()
  session.send(say("slow"))
  await waitFor(e => e.delta === "Hel")
  session.stop()
  await waitFor(e => e.type === "done")
  expect(of("error")).toEqual([])
  expect(text()).toBe("Hel")
  expect(sent(home, "turn/interrupt")).toEqual([{ threadId: "thread-1", turnId: "turn-1" }])
})

test("stop while the session boots ends the turn at once and starts no turn", async () => {
  const { home, session, of, waitFor } = open({ slowStart: 600 })
  session.send(say("stream"))
  await Bun.sleep(50)
  session.stop()
  await waitFor(e => e.type === "done", 300)
  await waitFor(e => e.type === "ready")
  await Bun.sleep(200)
  expect(sent(home, "turn/start")).toEqual([])
  expect(of("error")).toEqual([])
  expect(of("done")).toHaveLength(1)
  await session.send(say("stream"))
  await waitFor(e => e.delta === "World")
})

test("resume reuses the thread and still locks every turn", async () => {
  const { home, session, waitFor } = open({}, { resume: "thread-9" })
  await session.send(say("stream"))
  await waitFor(e => e.type === "done")
  expect((await waitFor(e => e.type === "ready")).session).toBe("thread-9")
  expect(sent(home, "thread/resume")[0].threadId).toBe("thread-9")
  expect(sent(home, "thread/start")).toEqual([])
  expect(sent(home, "turn/start")[0].environments).toEqual([])
})

test("a thread that can't be resumed starts fresh", async () => {
  const { home, session, waitFor } = open({}, { resume: "missing" })
  await session.start()
  expect((await waitFor(e => e.type === "ready")).session).toBe("thread-1")
  expect(sent(home, "thread/start")[0].environments).toEqual([])
})

test("signed out", async () => {
  const { session, of, waitFor } = open({ signedOut: true })
  expect(await session.start()).toBe(false)
  expect(of("error")[0].kind).toBe("signed_out")
  await session.send(say("stream"))
  await waitFor(e => e.type === "done")
  expect(of("ready")).toEqual([])
})

test("not installed", async () => {
  const { session, of } = open({}, { command: ["/nonexistent/codex"] })
  expect(await session.start()).toBe(false)
  expect(of("error")[0].kind).toBe("no_codex")
})

test("usage limit carries the reset time", async () => {
  const { session, of, waitFor } = open()
  await session.send(say("limit"))
  await waitFor(e => e.type === "done")
  expect(of("error")).toEqual([{ type: "error", chat: 7, kind: "limit", message: "You've hit your usage limit.", resetsAt: new Date(2000000000 * 1000).toISOString() }])
})

for (const [script, kind] of [["unauthorized", "signed_out"], ["other", "unknown"]])
  test(`turn failure ${script} is ${kind}`, async () => {
    const { session, of, waitFor } = open()
    await session.send(say(script))
    await waitFor(e => e.type === "done")
    expect(of("error").map(e => e.kind)).toEqual([kind])
  })

test("a lost connection reports offline once and stops the turn", async () => {
  const { home, session, of, waitFor } = open()
  await session.send(say("offline"))
  await waitFor(e => e.type === "done")
  expect(of("error").map(e => e.kind)).toEqual(["offline"])
  expect(sent(home, "turn/interrupt")).toHaveLength(1)
})

test("a crash ends the turn, and the next message resumes the thread", async () => {
  const { home, session, of, waitFor } = open()
  await session.send(say("crash"))
  await waitFor(e => e.type === "done")
  expect(of("error")[0].message).toContain("boom")
  await session.send(say("stream"))
  await waitFor(e => e.delta === "World")
  expect(sent(home, "thread/resume")[0].threadId).toBe("thread-1")
})

test("codex exiting during turn/start reports one error, then done", async () => {
  const { session, events, waitFor } = open()
  await session.send(say("die"))
  await waitFor(e => e.type === "done")
  await Bun.sleep(200)
  expect(events.map(e => e.type)).toEqual(["ready", "error", "done"])
})

test("a config warning means the lock didn't load, so the session refuses to start", async () => {
  const { session, of } = open({ warning: "Invalid configuration; using defaults." })
  expect(await session.start()).toBe(false)
  expect(of("error")[0]).toMatchObject({ kind: "unknown", message: expect.stringContaining("codex lock refused") })
  expect(of("ready")).toEqual([])
})

test("a different permission profile is refused", async () => {
  const { session, of } = open({ profile: ":workspace" })
  expect(await session.start()).toBe(false)
  expect(of("error")[0].message).toContain(":workspace")
})

test("approval requests are declined and logged, and the turn goes on", async () => {
  const { home, session, of, text, waitFor, logs } = open()
  await session.send(say("approval"))
  await waitFor(e => e.type === "done")
  const log = fakeLog(home)
  expect(log.find(e => e.approval).approval).toEqual({ decision: "decline" })
  expect(log.find(e => e.legacy).legacy.decision.denied.rejection).toBeString()
  expect(session.denials).toHaveLength(2)
  expect(session.breaches).toEqual([])
  expect(of("error")).toEqual([])
  expect(text()).toBe("I can't read that.")
  expect(logs.filter(l => l.startsWith("denied"))).toHaveLength(2)
})

test("a command that ran is a lock breach: the turn stops with an error", async () => {
  const { home, session, of, waitFor } = open()
  await session.send(say("breach"))
  await waitFor(e => e.type === "done")
  expect(session.breaches).toEqual(["commandExecution ls /books"])
  expect(of("error")[0]).toMatchObject({ kind: "unknown", message: "lock breach: commandExecution ls /books" })
  expect(sent(home, "turn/interrupt")).toHaveLength(1)
})
