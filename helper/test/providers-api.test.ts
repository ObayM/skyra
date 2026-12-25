import { afterAll, afterEach, expect, test } from "bun:test"
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { tool, z } from "../vendor/agent.js"
import { ApiSession, apiModels, apiStatus, imagesNote, oldImage, oldPages, trim } from "../src/providers/api.ts"
import { readApiConfig } from "../src/providers/apiconfig.ts"
import { collector, removeTempDirs, tempDir } from "./fakes/kit.ts"
import { startFakeApi } from "./fakes/openai.ts"

const api = startFakeApi()
const sessions: ApiSession[] = []
afterEach(() => sessions.splice(0).forEach(s => s.close()))
afterAll(() => {
  api.stop()
  removeTempDirs()
})

const say = (text: string) => [{ type: "text" as const, text }]
const replies = (...list: object[]) => say(`replies ${JSON.stringify(list)}`)
const shape = (events: any[]) => events.filter(e => e.type !== "ready").map(e => (e.type === "text" ? e.delta : e.type))

function writeConfig(dir: string, config: object) {
  const file = join(dir, "api.json")
  writeFileSync(file, JSON.stringify(config))
  return file
}

function open(extra: Partial<ConstructorParameters<typeof ApiSession>[0]> = {}, url = api.url) {
  const home = tempDir("skyra-api-test-")
  const config = writeConfig(home, { preset: "custom", baseUrl: `${url}/`, key: "sk-good" })
  const events = collector()
  const turn = { wrote: false, posed: false, stopping: false }
  const logs: string[] = []
  const ok = (text: string) => ({ content: [{ type: "text" as const, text }] })
  const tools = [
    tool("note_place", "Save the place.", { topic: z.string() }, async () => ok("Saved.")),
    tool("show_scene", "Show a scene.", { limn: z.string() }, async () => {
      turn.wrote = false
      return ok("Shown.")
    }),
    tool("ask_exercise", "Ask an exercise.", { limn: z.string() }, async () => {
      turn.posed = true
      return ok("Shown under your text. Your turn is over.")
    }),
    tool("read_pages", "Read pages.", { file: z.string(), pages: z.string().optional() }, async ({ file }) => ({
      content: [
        { type: "text" as const, text: `Page 1 of ${file}.` },
        { type: "image" as const, data: "UEFHRQ==", mimeType: "image/png" },
      ],
    })),
  ]
  const session = new ApiSession({
    chat: 7,
    home,
    config: () => readApiConfig(config),
    instructions: "Teach.",
    tools,
    shows: ["show_scene", "ask_exercise"],
    model: "fake-1",
    effort: "high",
    turn,
    emit: events.emit,
    log: (...parts) => logs.push(parts.join(" ")),
    ...extra,
  })
  sessions.push(session)
  const from = api.requests.length
  return { home, config, session, turn, logs, sent: () => api.requests.slice(from), ...events }
}

async function turnOf(o: ReturnType<typeof open>, blocks: Parameters<ApiSession["send"]>[0]) {
  const from = o.events.length
  await o.session.send(blocks)
  return o.events.slice(from).filter(e => e.type !== "ready")
}

test("streams text, sends the tools as functions with the chat's model and reasoning, and logs usage", async () => {
  const o = open()
  const events = await turnOf(o, say("stream"))
  expect(shape(events)).toEqual(["Hel", "lo", "done"])
  expect(o.events[0]).toEqual({ type: "ready", chat: 7, session: o.session.session, model: "fake-1" })
  expect(events.at(-1)).toEqual({ type: "done", chat: 7, session: o.session.session })
  const [body] = o.sent()
  expect(body.model).toBe("fake-1")
  expect(body.reasoning_effort).toBe("high")
  expect(body.stream).toBe(true)
  expect(body.messages).toEqual([
    { role: "system", content: "Teach." },
    { role: "user", content: "stream" },
  ])
  expect(body.tools.map((t: any) => t.function.name)).toEqual(["note_place", "show_scene", "ask_exercise", "read_pages"])
  expect(body.tools[3].function.parameters).toEqual({ type: "object", properties: { file: { type: "string" }, pages: { type: "string" } }, required: ["file"], additionalProperties: false })
  expect(api.auths.at(-1)).toBe("Bearer sk-good")
  expect(o.logs.find(l => l.startsWith("turn"))).toMatch(/^turn 7 \$0\.0001 \d+ms in 10 cached 3 out 5 fake-1$/)
  expect(o.logs.join("\n")).not.toContain("sk-good")
})

test("a tool call runs, its result goes back, and the reply goes on", async () => {
  const o = open()
  const events = await turnOf(
    o,
    replies({ say: ["Look."], calls: [{ name: "show_scene", args: { limn: "scene plane {}" } }] }, { say: ["A"], calls: [{ name: "note_place", args: { topic: "Slopes" } }] }, { say: ["B"] }),
  )
  expect(shape(events)).toEqual(["Look.", "drawing", "A", "\n\n", "B", "done"])
  const last = o.sent().at(-1)
  expect(last.messages.slice(2)).toEqual([
    { role: "assistant", content: "Look.", tool_calls: [{ id: "call-0", type: "function", function: { name: "show_scene", arguments: '{"limn":"scene plane {}"}' } }] },
    { role: "tool", tool_call_id: "call-0", content: "Shown." },
    { role: "assistant", content: "A", tool_calls: [{ id: "call-0", type: "function", function: { name: "note_place", arguments: '{"topic":"Slopes"}' } }] },
    { role: "tool", tool_call_id: "call-0", content: "Saved." },
  ])
})

test("bad arguments and unknown tools go back to the model as errors", async () => {
  const o = open()
  await turnOf(o, replies({ calls: [{ name: "note_place", args: { topic: 3 } }, { name: "shell", args: {} }] }, { say: ["Sorry."] }))
  const tools = o.sent().at(-1).messages.filter((m: any) => m.role === "tool")
  expect(tools[0].content).toStartWith("Error: ✖ Invalid input: expected string, received number")
  expect(tools[1].content).toBe("Error: There is no tool called shell.")
})

test("ask_exercise ends the turn without another call", async () => {
  const o = open()
  const events = await turnOf(o, replies({ say: ["Try this."], calls: [{ name: "ask_exercise", args: { limn: "quiz {}" } }] }, { say: ["never"] }))
  expect(shape(events)).toEqual(["Try this.", "drawing", "done"])
  expect(o.sent()).toHaveLength(1)
  const next = await turnOf(o, say("I picked 3"))
  expect(shape(next)).toEqual(["You said: I picked 3", "done"])
  expect(o.sent().at(-1).messages.slice(-3).map((m: any) => m.role)).toEqual(["assistant", "tool", "user"])
})

test("a steer goes in as a user message before the next call, and the app hears when it's taken", async () => {
  const o = open()
  const done = o.session.send(say("slow"))
  await o.waitFor(e => e.delta === "Hel")
  o.session.steer("s1", say("Wait, why?"))
  await done
  expect(shape(o.events)).toEqual(["Hel", "lo", "steered", "You said: Wait, why?", "done"])
  expect(o.events.find(e => e.type === "steered")).toEqual({ type: "steered", chat: 7, id: "s1" })
  expect(o.sent().at(-1).messages.slice(1)).toEqual([
    { role: "user", content: "slow" },
    { role: "assistant", content: "Hello" },
    { role: "user", content: "Wait, why?" },
  ])
  o.session.steer("late", say("too late"))
  expect(o.logs).toContain("api steer dropped 7")
})

test("images go as image_url parts, and a tool's images follow its result in a user message", async () => {
  const o = open()
  await turnOf(o, [...say("Check this."), { type: "image", data: "UEFE", mimeType: "image/png" }])
  expect(o.sent()[0].messages[1]).toEqual({
    role: "user",
    content: [
      { type: "text", text: "Check this." },
      { type: "image_url", image_url: { url: "data:image/png;base64,UEFE" } },
    ],
  })
  await turnOf(o, replies({ calls: [{ name: "read_pages", args: { file: "a.pdf", pages: "1" } }] }, { say: ["Read it."] }))
  expect(o.sent().at(-1).messages.slice(-2)).toEqual([
    { role: "tool", tool_call_id: "call-0", content: "Page 1 of a.pdf." },
    { role: "user", content: [{ type: "text", text: imagesNote }, { type: "image_url", image_url: { url: "data:image/png;base64,UEFHRQ==" } }] },
  ])
})

test("images go only with the turn that brought them: the learner's, and only the latest read", async () => {
  const o = open()
  const read = (file: string) => ({ calls: [{ name: "read_pages", args: { file, pages: "1" } }] })
  const pictures = (request: any) => JSON.stringify(request).match(/data:image/g)?.length ?? 0
  await turnOf(o, [...replies(read("a.pdf"), { say: ["Seen."] }), { type: "image", data: "UEFE", mimeType: "image/png" }])
  await turnOf(o, replies(read("b.pdf"), read("c.pdf"), { say: ["Read it."] }))
  await turnOf(o, say("stream"))
  expect(o.sent().map(pictures)).toEqual([1, 2, 0, 1, 1, 0])
  const last = o.sent().at(-1).messages
  expect(last[1].content[1]).toEqual({ type: "text", text: oldImage })
  expect(last.filter((m: any) => m.content?.[0]?.text === imagesNote).map((m: any) => m.content[1])).toEqual(Array(3).fill({ type: "text", text: oldPages }))
  expect(readFileSync(join(o.home, "sessions", `${o.session.session}.json`), "utf8")).not.toContain("data:image")
})

test("401 says signed out and 429 says limit, with the reset time", async () => {
  const o = open()
  const refused = await turnOf(o, replies({ status: 401, error: "No auth credentials found" }))
  expect(refused.map(e => [e.type, e.kind])).toEqual([["error", "signed_out"], ["done", undefined]])
  const limited = await turnOf(o, replies({ status: 429, headers: { "retry-after": "30" } }))
  expect(limited[0]).toMatchObject({ type: "error", kind: "limit" })
  expect(Date.parse(limited[0].resetsAt) - Date.now()).toBeWithin(25_000, 31_000)
  const broke = await turnOf(o, replies({ status: 402, error: "Insufficient credits" }))
  expect(broke[0].kind).toBe("limit")
  expect(shape(await turnOf(o, say("stream")))).toEqual(["Hel", "lo", "done"])
})

test("a key the endpoint refuses, or no key at all, says signed out", async () => {
  const o = open()
  writeConfig(o.home, { preset: "openrouter", baseUrl: api.url, key: "sk-wrong" })
  expect((await turnOf(o, say("stream")))[0]).toMatchObject({ type: "error", kind: "signed_out" })
  writeConfig(o.home, { preset: "openrouter", baseUrl: api.url, key: "" })
  expect((await turnOf(o, say("stream")))[0]).toMatchObject({ type: "error", kind: "signed_out" })
})

test("an endpoint nobody answers is offline", async () => {
  const o = open({}, "http://127.0.0.1:1/v1")
  expect((await turnOf(o, say("stream")))[0]).toMatchObject({ type: "error", kind: "offline" })
})

test("a model that refuses images: one clear error, the images are dropped, and the chat goes on", async () => {
  const picky = startFakeApi({ noImages: true })
  try {
    const o = open({}, picky.url)
    const events = await turnOf(o, [...say("Check this."), { type: "image", data: "UEFE", mimeType: "image/png" }])
    expect(events.map(e => [e.type, e.kind])).toEqual([["error", "images"], ["done", undefined]])
    expect(shape(await turnOf(o, say("stream")))).toEqual(["Hel", "lo", "done"])
    expect(JSON.stringify(picky.requests.at(-1))).not.toContain("image_url")
  } finally {
    picky.stop()
  }
})

test("a text-only model is learned from its first refusal: that read is redone as text, and later reads come as text", async () => {
  const picky = startFakeApi({ noImages: true })
  try {
    const asked: unknown[] = []
    const read = tool("read_pages", "Read pages.", { file: z.string(), pages: z.string().optional() }, async (_, extra: any) => {
      asked.push(extra.images)
      if (extra.images === false) return { content: [{ type: "text" as const, text: "Page 1 of a.pdf, as text: oxytocin." }] }
      return { content: [{ type: "text" as const, text: "Page 1 of a.pdf." }, { type: "image" as const, data: "UEFHRQ==", mimeType: "image/png" }] }
    })
    const o = open({ tools: [read] }, picky.url)
    const call = { calls: [{ name: "read_pages", args: { file: "a.pdf", pages: "1" } }] }
    expect(shape(await turnOf(o, replies(call, { say: ["Read it."] })))).toEqual(["Read it.", "done"])
    expect(asked).toEqual([true, false])
    expect(picky.requests.at(-1).messages.at(-1)).toEqual({ role: "tool", tool_call_id: "call-0", content: "Page 1 of a.pdf, as text: oxytocin." })
    expect(o.logs.filter(l => l.startsWith("api model takes text only"))).toHaveLength(1)
    expect(shape(await turnOf(o, replies(call, { say: ["Again."] })))).toEqual(["Again.", "done"])
    expect(asked).toEqual([true, false, false])
    expect(picky.requests.filter(r => JSON.stringify(r).includes("image_url"))).toHaveLength(1)
  } finally {
    picky.stop()
  }
})

test("an endpoint that refuses reasoning_effort gets one retry without it", async () => {
  const plain = startFakeApi({ noReasoning: true })
  try {
    const o = open({}, plain.url)
    expect(shape(await turnOf(o, say("stream")))).toEqual(["Hel", "lo", "done"])
    expect(shape(await turnOf(o, say("stream")))).toEqual(["Hel", "lo", "done"])
    expect(plain.requests.map(r => r.reasoning_effort)).toEqual(["high", undefined, undefined])
  } finally {
    plain.stop()
  }
})

test("stop ends the turn without an error, keeps what was said, and the next turn works", async () => {
  const o = open()
  const done = o.session.send(say("slow"))
  await o.waitFor(e => e.delta === "Hel")
  o.session.stop()
  await done
  expect(shape(o.events)).toEqual(["Hel", "done"])
  expect(shape(await turnOf(o, say("stream")))).toEqual(["Hel", "lo", "done"])
  expect(o.sent().at(-1).messages.slice(1, 3)).toEqual([
    { role: "user", content: "slow" },
    { role: "assistant", content: "Hel" },
  ])
})

test("a session resumes from its file", async () => {
  const first = open()
  await turnOf(first, say("stream"))
  const saved = JSON.parse(readFileSync(join(first.home, "sessions", `${first.session.session}.json`), "utf8"))
  expect(saved.messages).toEqual([
    { role: "user", content: "stream" },
    { role: "assistant", content: "Hello" },
  ])
  const again = open({ home: first.home, resume: first.session.session })
  expect(again.session.session).toBe(first.session.session)
  await turnOf(again, say("more"))
  expect(again.sent().at(-1).messages.slice(1).map((m: any) => m.content)).toEqual(["stream", "Hello", "more"])
})

test("trimming drops the oldest turns and never splits a tool call from its result", () => {
  const turn = (n: number) => [
    { role: "user", content: `question ${n} ${"x".repeat(100)}` },
    { role: "assistant", content: null, tool_calls: [{ id: "c", type: "function", function: { name: "note_place", arguments: "{}" } }] },
    { role: "tool", tool_call_id: "c", content: "Saved." },
    { role: "assistant", content: "answer" },
  ]
  const messages = [1, 2, 3].flatMap(turn)
  expect(trim(messages, 10_000)).toEqual(messages)
  const kept = trim(messages, 260)
  expect(kept[0].content).toStartWith("question 2")
  expect(kept).toHaveLength(8)
  expect(trim(messages, 10)[0].content).toStartWith("question 3")
})

test("models: chat models from /models, each with none to high reasoning, high by default", async () => {
  expect(apiModels({ data: [{ id: "fake-1", name: "Fake One" }, { id: "fake-2" }, { id: "text-embedding-3-small" }, { id: "g", type: "embedding" }, { id: "p", architecture: { output_modalities: ["image"] } }] })).toEqual([
    { id: "fake-1", name: "Fake One", efforts: ["none", "low", "medium", "high"], defaultEffort: "high" },
    { id: "fake-2", name: "fake-2", efforts: ["none", "low", "medium", "high"], defaultEffort: "high" },
  ])
  const dir = tempDir("skyra-api-status-")
  expect(await apiStatus(readApiConfig(join(dir, "missing.json")))).toEqual({ signedIn: false, models: [] })
  expect((await apiStatus(readApiConfig(writeConfig(dir, { preset: "openai", baseUrl: api.url, key: "sk-good" })))).models).toHaveLength(2)
  expect(await apiStatus(readApiConfig(writeConfig(dir, { preset: "openai", baseUrl: api.url, key: "sk-bad" })))).toEqual({ signedIn: false, models: [], problem: "signed_out" })
  expect(await apiStatus(readApiConfig(writeConfig(dir, { preset: "local", baseUrl: "http://127.0.0.1:1/v1" })))).toEqual({ signedIn: true, models: [], problem: "offline" })
  expect(await apiStatus(readApiConfig(writeConfig(dir, { preset: "openai", baseUrl: api.url })))).toEqual({ signedIn: false, models: [] })
})

const main = join(import.meta.dir, "../src/main.ts")
const helpers: Bun.Subprocess<"pipe", "pipe", "pipe">[] = []
afterEach(async () => {
  for (const proc of helpers.splice(0)) {
    proc.stdin.end()
    await proc.exited
  }
})

function startHelper(config: object | null) {
  const data = tempDir("skyra-api-main-")
  const skyra = join(data, "skyra")
  if (config) {
    mkdirSync(skyra, { recursive: true })
    writeConfig(skyra, config)
  }
  const proc = Bun.spawn([process.execPath, main], {
    stdin: "pipe",
    stdout: "pipe",
    stderr: "pipe",
    env: { PATH: "/usr/bin:/bin", HOME: tempDir("skyra-api-home-"), XDG_DATA_HOME: data, ...(process.env.LIMN ? { LIMN: process.env.LIMN } : {}) },
  })
  helpers.push(proc)
  const events = collector()
  const logs: string[] = []
  ;(async () => {
    let buffer = ""
    for await (const chunk of proc.stdout) {
      buffer += new TextDecoder().decode(chunk)
      let newline
      while ((newline = buffer.indexOf("\n")) >= 0) {
        events.emit(JSON.parse(buffer.slice(0, newline)))
        buffer = buffer.slice(newline + 1)
      }
    }
  })()
  ;(async () => {
    for await (const chunk of proc.stderr) logs.push(new TextDecoder().decode(chunk))
  })()
  const write = (message: object) => {
    proc.stdin.write(JSON.stringify(message) + "\n")
    proc.stdin.flush()
  }
  async function turn(message: object) {
    const from = events.events.length
    write({ chat: "c1", ...message })
    await events.waitFor(m => events.events.indexOf(m) >= from && m.type === "done")
    return events.events.slice(from)
  }
  return { skyra, logs, write, turn, ...events }
}

const goodConfig = () => ({ preset: "openrouter", baseUrl: api.url, key: "sk-good" })
const apiHello = (h: ReturnType<typeof startHelper>) => h.waitFor(m => m.type === "hello" && m.providers.some((p: any) => p.id === "api")).then(m => m.providers.find((p: any) => p.id === "api"))

const lessonScene = `scene plane {
  x: [-1, 3]
  y: [-1, 9]
  curve f = x^2
}`

const lessonQuiz = `quiz {
  ask "Which is bigger?"
  skill: "comparing numbers"
  * "3"
  - "2"
}`

test("through main.ts: hello, models, and a lesson turn with a scene and an exercise card", async () => {
  const h = startHelper(goodConfig())
  expect(await apiHello(h)).toEqual({ id: "api", path: api.url, version: null, signedIn: true })
  expect((await h.waitFor(m => m.type === "models" && m.provider === "api")).models.map((m: any) => m.id)).toEqual(["fake-1", "fake-2"])
  const folder = tempDir("skyra-api-subject-")
  writeFileSync(join(folder, "notes.txt"), "Atoms first.")
  h.write({ type: "open", chat: "c1", cwd: "/tmp", provider: "api", model: "fake-2", effort: "medium", folder, name: "Chemistry", field: "chemistry" })
  const ready = await h.waitFor(m => m.chat === "c1" && m.type === "ready")
  expect(ready.model).toBe("fake-2")
  const from = api.requests.length
  const events = await h.turn({
    type: "send",
    text: `replies ${JSON.stringify([
      { say: ["Look."], calls: [{ name: "read_pages", args: { file: "notes.txt" } }, { name: "show_scene", args: { teach: "Drag the point.", limn: lessonScene, title: "Parabola" } }] },
      { calls: [{ name: "ask_exercise", args: { teach: "Now guess.", limn: lessonQuiz } }] },
      { say: ["never"] },
    ])}`,
  })
  expect(events.map(m => (m.type === "text" ? m.delta : m.type))).toEqual(["Look.", "drawing", "\n\nDrag the point.", "scene", "drawing", "Now guess.", "exercise", "done"])
  expect(events.find(m => m.type === "exercise").exercise.prompt).toBe("Which is bigger?")
  const [first, second] = api.requests.slice(from)
  expect(api.requests.length - from).toBe(2)
  expect(first.model).toBe("fake-2")
  expect(first.reasoning_effort).toBe("medium")
  expect(first.messages[0].content).toContain(`This chat is a lesson in the learner's subject "Chemistry". These are the files in its folder:\n- notes.txt`)
  expect(first.tools.map((t: any) => t.function.name)).toEqual(["note_place", "show_scene", "ask_exercise", "work_example", "mark_pad", "mark_photo", "remember", "set_language", "limn_lines", "propose_cards", "plan_lesson", "next_lesson", "crop_figure", "read_pages", "find_files"])
  expect(second.messages.filter((m: any) => m.role === "tool").map((m: any) => m.content)).toEqual(["Atoms first.", "Shown."])
  for (let tries = 0; tries < 50 && !/turn c1 /.test(h.logs.join("")); tries++) await Bun.sleep(20)
  expect(h.logs.join("")).toMatch(/turn c1 \$0\.0002 \d+ms in 20 cached 6 out 10 fake-2/)
  expect(h.logs.join("")).not.toContain("sk-good")
})

test("through main.ts: an exam chat gets the exam prompt and marks its questions", async () => {
  const h = startHelper(goodConfig())
  h.write({ type: "open", chat: "c1", cwd: "/tmp", provider: "api", model: "fake-1", exam: { difficulty: "brutal", scope: "Kepler's laws", count: 1 } })
  await h.waitFor(m => m.chat === "c1" && m.type === "ready")
  const from = api.requests.length
  const events = await h.turn({
    type: "send",
    text: `replies ${JSON.stringify([{ calls: [{ name: "mark_question", args: { number: 1, concept: "Kepler's third law", result: "wrong", explain: "Square the period." } }] }, { calls: [{ name: "finish_exam", args: { weak: ["Kepler's third law"] } }] }, { say: ["never"] }])}`,
  })
  expect(events.map(m => (m.type === "text" ? m.delta : m.type))).toEqual(["exam_mark", "Square the period.", "exam_done", "done"])
  const first = api.requests[from]
  expect(first.messages[0].content).toStartWith("You are Skyra, a calm examiner.")
  expect(first.tools.map((t: any) => t.function.name)).toEqual(["note_place", "show_scene", "ask_exercise", "mark_pad", "mark_photo", "remember", "set_language", "limn_lines", "mark_question", "finish_exam"])
})

test("through main.ts: a steer reaches the running turn", async () => {
  const h = startHelper(goodConfig())
  h.write({ type: "open", chat: "c1", cwd: "/tmp", provider: "api", model: "fake-1" })
  await h.waitFor(m => m.chat === "c1" && m.type === "ready")
  const from = h.events.length
  h.write({ type: "send", chat: "c1", text: "slow" })
  await h.waitFor(m => h.events.indexOf(m) >= from && m.delta === "Hel")
  h.write({ type: "steer", chat: "c1", id: "s1", text: "Why?" })
  await h.waitFor(m => h.events.indexOf(m) >= from && m.type === "done")
  expect(h.events.slice(from).filter(m => m.chat === "c1").map(m => (m.type === "text" ? m.delta : m.type))).toEqual(["Hel", "lo", "steered", "You said: Why?", "done"])
})

test("through main.ts: with nothing set up, hello says signed out and a send says so too", async () => {
  const h = startHelper(null)
  expect(await apiHello(h)).toEqual({ id: "api", path: "", version: null, signedIn: false })
  h.write({ type: "open", chat: "c1", cwd: "/tmp", provider: "api", model: "fake-1" })
  const events = await h.turn({ type: "send", text: "hi" })
  expect(events.filter(m => m.chat === "c1" && m.type !== "ready").map(m => [m.type, m.kind])).toEqual([["error", "signed_out"], ["done", undefined]])
  mkdirSync(h.skyra, { recursive: true })
  writeConfig(h.skyra, goodConfig())
  h.write({ type: "signin", provider: "api" })
  await h.waitFor(m => m.type === "hello" && m.providers.find((p: any) => p.id === "api")?.signedIn)
  const after = await h.turn({ type: "send", text: "stream" })
  expect(after.filter(m => m.chat === "c1").map(m => (m.type === "text" ? m.delta : m.type))).toEqual(["ready", "Hel", "lo", "done"])
})
