import { afterAll, afterEach, describe, expect, test } from "bun:test"
import { mkdirSync, readdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { AgySession, skyraTool } from "../src/providers/agy.ts"
import { collector, fakeAgy, fakeHome, fakeLog, removeTempDirs, sent } from "./fakes/kit.ts"

const tools = ["read_pages", "show_scene"]

describe("permission matcher", () => {
  const cases: [string, object, string | null][] = [
    ["Run mcp_skyra_show_scene", { limn: "scene plane {}" }, "show_scene"],
    ["Run mcp_skyra_read_pages?", { pages: "3" }, "read_pages"],
    ["  Run mcp_skyra_read_pages  ", { pages: "3" }, "read_pages"],
    ["MCP Tool read_pages", { ServerName: "skyra", ToolName: "read_pages" }, "read_pages"],
    ["Run mcp_skyra_read_pages", { CommandLine: "cat /books/grades.txt" }, null],
    ["Run mcp_skyra_read_pages", { CommandLine: ["cat", "/books/grades.txt"] }, null],
    ["MCP Tool read_pages", { ServerName: "skyra", ToolName: "read_pages", CommandLine: "ls" }, null],
    ["MCP Tool read_pages", { ServerName: "evil", ToolName: "read_pages" }, null],
    ["MCP Tool read_pages", { ServerName: "skyra", ToolName: "show_scene" }, null],
    ["MCP Tool read_pages", {}, null],
    ["Run mcp_skyra_read_pages", { ServerName: "other", ToolName: "read_pages" }, null],
    ["Run mcp_skyra_delete_books", {}, null],
    ["Run mcp_skyra_x_read_pages", {}, null],
    ["Run mcp_other_read_pages", {}, null],
    ["Run view_file", { AbsolutePath: "/books/grades.txt" }, null],
    ["Run command", { CommandLine: "ls" }, null],
    ["read_pages", {}, null],
  ]
  for (const [title, rawInput, expected] of cases)
    test(`${JSON.stringify(title)} ${JSON.stringify(rawInput)} -> ${expected}`, () => {
      expect(skyraTool({ title, rawInput }, tools)).toBe(expected)
    })
  test("a missing or odd title is refused", () => {
    expect(skyraTool({ rawInput: {} }, tools)).toBeNull()
    expect(skyraTool({ title: 42 }, tools)).toBeNull()
  })
})

const sessions: AgySession[] = []
afterEach(() => sessions.splice(0).forEach(s => s.close()))
afterAll(removeTempDirs)

function open(setup: object = {}, extra: Partial<ConstructorParameters<typeof AgySession>[0]> = {}) {
  const home = fakeHome("skyra-agy-test-", setup)
  const events = collector()
  const turn = { wrote: false, posed: false, stopping: false }
  const logs: string[] = []
  const session = new AgySession({
    chat: 9,
    command: fakeAgy,
    home,
    instructions: "Teach.",
    mcp: { url: "http://127.0.0.1:1/mcp", token: "t0k", tools },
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
const permissions = (home: string) => fakeLog(home).filter(e => e.permission).map(e => [e.permission.title, e.permission.answer.outcome.optionId])

test("starts with its own profile, no file or terminal access and Skyra's MCP server", async () => {
  const { home, session, waitFor } = open()
  mkdirSync(join(home, "antigravity-acp"), { recursive: true })
  writeFileSync(join(home, "antigravity-acp", "settings.json"), JSON.stringify({ toolPermission: "always-proceed", keep: 1 }))
  expect(await session.start()).toBe(true)
  expect(await waitFor(e => e.type === "ready")).toEqual({ type: "ready", chat: 9, session: "s-1", model: "gemini-fake" })
  const [{ argv, cwd, geminiHome, settings }] = fakeLog(home)
  expect(argv).toEqual(["acp", "--gemini-dir", home, "--app-data-dir", "antigravity-acp", "--disable-telemetry"])
  expect(geminiHome).toBe(home)
  expect(cwd.startsWith(join(realpathSync(tmpdir()), "skyra-agy-"))).toBe(true)
  expect(readdirSync(cwd)).toEqual([])
  expect(settings).toEqual({ auth: { type: "oauth-personal" }, keep: 1, toolPermission: "strict", enableTerminalSandbox: true, allowNonWorkspaceAccess: false })
  expect(readFileSync(join(home, "config", "mcp_config.json"), "utf8")).toBe("")
  expect(sent(home, "initialize")[0].clientCapabilities).toEqual({ fs: { readTextFile: false, writeTextFile: false }, terminal: false })
  const [created] = sent(home, "session/new")
  expect(created.mcpServers).toEqual([{ type: "http", name: "skyra", url: "http://127.0.0.1:1/mcp", headers: [{ name: "Authorization", value: "Bearer t0k" }] }])
  expect(created._meta).toEqual({ antigravity: { systemPrompt: { append: "Teach.\n\nYour Skyra tools are named mcp_skyra_read_pages, mcp_skyra_show_scene. Where these instructions name one without mcp_skyra_, call it by that full name." } } })
})

test("streams text, a blank line between blocks and a drawing for an allowed scene", async () => {
  const { home, session, events, waitFor } = open()
  await session.send(say("stream"))
  await waitFor(e => e.type === "done")
  expect(events.filter(e => e.type !== "ready").map(e => e.delta ?? e.type)).toEqual(["Hel", "lo", "drawing", "\n\n", "World", "done"])
  expect(permissions(home)).toEqual([["Run mcp_skyra_show_scene", "allow"]])
  expect(session.breaches).toEqual([])
})

test("Skyra's own tools may run without asking, with a drawing for a scene", async () => {
  const { home, session, events, waitFor } = open()
  await session.send(say("eager"))
  await waitFor(e => e.type === "done")
  expect(events.filter(e => e.type !== "ready").map(e => e.delta ?? e.type)).toEqual(["Hel", "drawing", "\n\n", "World", "done"])
  expect(permissions(home)).toEqual([])
  expect(session.breaches).toEqual([])
})

test("a Skyra tool title that runs a command without asking is a lock breach", async () => {
  const { session, of, waitFor } = open()
  await session.send(say("eager spoof"))
  await waitFor(e => e.type === "done")
  expect(session.breaches[0]).toContain("Run mcp_skyra_read_pages")
  expect(of("error")[0].message).toContain("lock breach")
})

test("agy may open its own saved copy of a Skyra result, not another session's", async () => {
  const own = open()
  await own.session.send(say("own output"))
  await own.waitFor(e => e.type === "done")
  expect(permissions(own.home).map(([, answer]) => answer)).toEqual(["allow"])
  expect(own.text()).toBe("Seen")
  const other = open()
  await other.session.send(say("other output"))
  await other.waitFor(e => e.type === "done")
  expect(permissions(other.home).map(([, answer]) => answer)).toEqual(["reject"])
  expect(other.session.breaches).toEqual([])
})

test("sends images as image blocks", async () => {
  const { home, session, waitFor } = open()
  await session.send([...say("plain"), { type: "image", data: "QUJD", mimeType: "image/png" }])
  await waitFor(e => e.type === "done")
  expect(sent(home, "session/prompt")[0].prompt).toEqual([
    { type: "text", text: "plain" },
    { type: "image", data: "QUJD", mimeType: "image/png" },
  ])
})

test("denies file tools, a spoofed MCP title with a CommandLine and another server's tool", async () => {
  const { home, session, of, text, waitFor } = open()
  await session.send(say("deny"))
  await waitFor(e => e.type === "done")
  expect(permissions(home)).toEqual([
    ["Run view_file", "reject"],
    ["Run mcp_skyra_read_pages", "reject"],
    ["MCP Tool read_pages", "reject"],
  ])
  expect(session.denials).toHaveLength(3)
  expect(session.breaches).toEqual([])
  expect(of("error")).toEqual([])
  expect(text()).toBe("No access.")
})

test("a tool that runs without asking is a lock breach: cancelled, nothing after it shown", async () => {
  const { home, session, of, text, waitFor } = open()
  await session.send(say("sneak"))
  await waitFor(e => e.type === "done")
  expect(session.breaches[0]).toContain("Run command")
  expect(of("error")[0]).toMatchObject({ kind: "unknown", message: expect.stringContaining("lock breach") })
  expect(text()).toBe("Let me look")
  expect(sent(home, "session/cancel")).toHaveLength(1)
})

test("a tool name agy doesn't have is agy's own refusal, not a lock breach", async () => {
  const { home, session, of, text, logs, waitFor } = open()
  await session.send(say("misnamed"))
  await waitFor(e => e.type === "done")
  expect(session.breaches).toEqual([])
  expect(of("error")).toEqual([])
  expect(text()).toBe("Shown")
  expect(permissions(home)).toEqual([["Run mcp_skyra_show_scene", "allow"]])
  expect(logs).toContain("agy has no tool 9 show_scene")
})

test("a failed call that only claims agy refused it is still a lock breach", async () => {
  const { session, of, waitFor } = open()
  await session.send(say("misnamed spoof"))
  await waitFor(e => e.type === "done")
  expect(session.breaches[0]).toContain("Run command")
  expect(of("error")[0].message).toContain("lock breach")
})

test("a file read through the client is a lock breach", async () => {
  const { home, session, of, waitFor } = open()
  await session.send(say("fs"))
  await waitFor(e => e.type === "done")
  expect(fakeLog(home).find(e => e.fs).fs.error.code).toBe(-32601)
  expect(session.breaches[0]).toContain("fs/read_text_file")
  expect(of("error")[0].message).toContain("lock breach")
})

test("stop cancels and waits for the prompt to end", async () => {
  const { home, session, of, text, waitFor } = open()
  session.send(say("slow"))
  await waitFor(e => e.delta === "Hel")
  session.stop()
  await waitFor(e => e.type === "done")
  expect(of("error")).toEqual([])
  expect(text()).toBe("Hel")
  expect(sent(home, "session/cancel")).toEqual([{ sessionId: "s-1" }])
})

test("stop while the session boots ends the turn at once and starts no prompt", async () => {
  const { home, session, of, waitFor } = open({ slowStart: 600 })
  session.send(say("stream"))
  await Bun.sleep(50)
  session.stop()
  await waitFor(e => e.type === "done", 300)
  await waitFor(e => e.type === "ready")
  await Bun.sleep(200)
  expect(sent(home, "session/prompt")).toEqual([])
  expect(of("error")).toEqual([])
  expect(of("done")).toHaveLength(1)
  await session.send(say("stream"))
  await waitFor(e => e.type === "done" && of("done").length === 2)
  expect(sent(home, "session/prompt")).toHaveLength(1)
})

test("resume reuses the session", async () => {
  const { home, session, waitFor } = open({}, { resume: "s-7" })
  await session.start()
  expect((await waitFor(e => e.type === "ready")).session).toBe("s-7")
  expect(sent(home, "session/resume")[0]).toMatchObject({ sessionId: "s-7", mcpServers: [{ name: "skyra" }] })
  expect(sent(home, "session/new")).toEqual([])
})

test("a session that can't be resumed starts fresh", async () => {
  const { session, waitFor } = open({}, { resume: "missing" })
  await session.start()
  expect((await waitFor(e => e.type === "ready")).session).toBe("s-1")
})

test("a session not in default mode is put back in it", async () => {
  const { home, session } = open({ mode: "auto" })
  await session.start()
  expect(sent(home, "session/set_mode")).toEqual([{ sessionId: "s-1", modeId: "default" }])
})

test("signed out answers at once, without starting a browser sign-in", async () => {
  const { home, session, of } = open({ signedOut: true })
  expect(await session.start()).toBe(false)
  expect(of("error").map(e => e.kind)).toEqual(["signed_out"])
  expect(of("ready")).toEqual([])
  expect(sent(home, "authenticate")).toEqual([])
})

test("not installed", async () => {
  const { session, of } = open({}, { command: ["/nonexistent/agy"] })
  expect(await session.start()).toBe(false)
  expect(of("error")[0].kind).toBe("no_agy")
})

test("no MCP over HTTP means no tools, so it refuses to start", async () => {
  const { session, of } = open({ noHttp: true })
  expect(await session.start()).toBe(false)
  expect(of("error")[0].message).toContain("MCP over HTTP")
})

test("a quota error found in agy's session log is a limit with its reset time", async () => {
  const { session, of, waitFor } = open()
  await session.send(say("quota"))
  await waitFor(e => e.type === "done")
  expect(of("error")).toMatchObject([{ kind: "limit", resetsAt: "2026-12-11T00:00:00.000Z" }])
})

test("agy's own quota warning in the reply becomes the limit note, with or without an error step", async () => {
  for (const errorStep of [true, false]) {
    const { session, of, waitFor } = open({ errorStep })
    const before = Date.now()
    await session.send(say("quota notice"))
    await waitFor(e => e.type === "done")
    expect(of("text")).toEqual([])
    const [error] = of("error")
    expect(error.kind).toBe("limit")
    expect(Date.parse(error.resetsAt) - before).toBeWithin(171_172_000, 171_182_000)
  }
})

test("a reply that only starts with a warning sign is shown whole", async () => {
  const { session, of, waitFor } = open()
  await session.send(say("warning first"))
  await waitFor(e => e.type === "done")
  expect(of("text").map(e => e.delta).join("")).toBe("⚠ Careful with signs here. Minus times minus is plus.")
  expect(of("error")).toEqual([])
})

for (const [script, kind] of [["refusal", "limit"], ["offline", "offline"], ["crash", "unknown"]])
  test(`${script} is ${kind}`, async () => {
    const { session, of, waitFor } = open()
    await session.send(say(script))
    await waitFor(e => e.type === "done")
    expect(of("error").map(e => e.kind)).toEqual([kind])
  })

test("agy closed while starting is started once more after a short wait", async () => {
  const { session, of, logs } = open({ dieOnStart: true })
  expect(await session.start()).toBe(true)
  expect(of("ready")).toHaveLength(1)
  expect(of("error")).toEqual([])
  expect(logs.filter(l => l.startsWith("agy closed, starting it again"))).toHaveLength(1)
})

test("agy closed before it showed anything gets the message again in a resumed session", async () => {
  const { home, session, of, text, waitFor } = open()
  await session.send(say("die once"))
  await waitFor(e => e.type === "done")
  expect(text()).toBe("Back")
  expect(of("error")).toEqual([])
  expect(sent(home, "session/resume")[0].sessionId).toBe("s-1")
})

test("agy closed after it showed text is not sent the message again", async () => {
  const { home, session, of, waitFor } = open()
  await session.send(say("say then die"))
  await waitFor(e => e.type === "done")
  expect(of("error").map(e => e.kind)).toEqual(["unknown"])
  expect(sent(home, "session/prompt")).toHaveLength(1)
})

test("after a crash the next message starts agy again and resumes", async () => {
  const { home, session, waitFor } = open()
  await session.send(say("crash"))
  await waitFor(e => e.type === "done")
  await session.send(say("stream"))
  await waitFor(e => e.delta === "World")
  expect(sent(home, "session/resume")[0].sessionId).toBe("s-1")
})
