import { afterAll, afterEach, describe, expect, test } from "bun:test"
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { callTool } from "./fakes/mcp.ts"
import { unsetLanguage, workingPhoto } from "../src/teacher.ts"
import { collector, fakeBinary, fakeLog, figureBinary, removeTempDirs, sent, tempDir } from "./fakes/kit.ts"
import { makePdf } from "./pdf.ts"

type Name = "codex" | "agy"

const main = join(import.meta.dir, "../src/main.ts")
const running: ReturnType<typeof startHelper>[] = []
afterEach(async () => {
  for (const h of running.splice(0)) {
    h.proc.stdin.end()
    await h.proc.exited
  }
})
afterAll(removeTempDirs)

function startHelper(name: Name | null, setup: object = {}, env: Record<string, string> = {}) {
  const data = tempDir("skyra-main-data-")
  const bin = tempDir("skyra-main-bin-")
  const home = join(data, "skyra/providers", name ?? "none")
  mkdirSync(home, { recursive: true })
  writeFileSync(join(home, "fake.json"), JSON.stringify(setup))
  const codex = fakeBinary(bin, "codex")
  const agy = fakeBinary(bin, "agy")
  const proc = Bun.spawn([process.execPath, main], {
    stdin: "pipe",
    stdout: "pipe",
    stderr: "pipe",
    env: {
      PATH: "/usr/bin:/bin",
      HOME: tempDir("skyra-main-home-"),
      XDG_DATA_HOME: data,
      SKYRA_CODEX: codex,
      SKYRA_AGY: agy,
      SKYRA_FIGURE: figureBinary,
      ...(process.env.LIMN ? { LIMN: process.env.LIMN } : {}),
      ...env,
    },
  })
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
  const h = {
    proc,
    name: name!,
    home,
    codex,
    agy,
    logs,
    ...events,
    write(message: object) {
      proc.stdin.write(JSON.stringify(message) + "\n")
      proc.stdin.flush()
    },
    since(from: number, test: (m: any) => boolean, timeout?: number) {
      return events.waitFor(m => events.events.indexOf(m) >= from && test(m), timeout)
    },
  }
  running.push(h)
  return h
}

type Helper = ReturnType<typeof startHelper>

function open(h: Helper, extra: object = {}) {
  h.write({ type: "open", chat: "c1", cwd: "/tmp", provider: h.name, ...extra })
  return h.waitFor(m => m.chat === "c1" && (m.type === "ready" || m.type === "error"))
}

const stateOf = (h: Helper, id: string) => h.waitFor(m => m.type === "hello" && m.providers.some((p: any) => p.id === id)).then(m => m.providers.find((p: any) => p.id === id))
const chatErrors = (h: Helper) => h.of("error").filter(m => m.chat !== undefined)

async function turn(h: Helper, message: object) {
  const from = h.events.length
  h.write({ chat: "c1", ...message })
  await h.since(from, m => m.type === "done")
  return h.events.slice(from).filter(m => m.type !== "models")
}

const say = (text: string) => ({ type: "send", text })
const tools = (...steps: object[]) => `tools ${JSON.stringify(steps)}`
const shape = (events: any[]) => events.map(m => (m.type === "text" ? m.delta : m.type))
const firstStart = (h: Helper) => (h.name === "codex" ? sent(h.home, "thread/start")[0] : sent(h.home, "session/new").find(p => p.mcpServers.length))
const prompts = (h: Helper) => (h.name === "codex" ? sent(h.home, "turn/start").map(p => p.input) : sent(h.home, "session/prompt").map(p => p.prompt))
const toolResults = (h: Helper) => fakeLog(h.home).filter(e => e.tool)
const spawns = (h: Helper) => fakeLog(h.home).filter(e => e.cwd)

function mcpServer(h: Helper) {
  const params = firstStart(h)
  if (h.name === "codex") {
    const server = params.config["mcp_servers.skyra"]
    return { url: server.url, auth: server.http_headers.Authorization }
  }
  const [server] = params.mcpServers
  return { url: server.url, auth: server.headers[0].value }
}

function makeSubject() {
  const folder = tempDir("skyra-main-subject-")
  writeFileSync(join(folder, "chem lesson.pdf"), makePdf(["PAGE ONE", "PAGE TWO"]))
  writeFileSync(join(folder, "notes.txt"), "Atoms first.")
  return folder
}

const scene = `scene plane {
  x: [-1, 3]
  y: [-1, 9]
  param a = 1 { range: [-1, 3], step: 0.1 }
  curve f = x^2
  point p = (a, a^2) { drag: x -> a }
}`

const quiz = `quiz {
  ask "Which is bigger?"
  skill: "comparing numbers"
  * "3"
  - "2"
}`

describe.each(["codex", "agy"] as const)("%s through main.ts", name => {
  const session = name === "codex" ? "thread-1" : "s-1"
  const hello = (h: Helper, signedIn: boolean) => ({ id: name, path: h[name], version: name === "codex" ? "0.180.0" : "1.5.27", signedIn })

  test("hello names the agent and its state, open warms a session with the subject's files", async () => {
    const h = startHelper(name)
    const folder = makeSubject()
    expect(await stateOf(h, name)).toEqual(hello(h, true))
    expect(await open(h, { folder, name: "Chemistry", field: "chemistry" })).toEqual({ type: "ready", chat: "c1", session, model: name === "codex" ? "gpt-fake" : "gemini-fake" })
    const params = firstStart(h)
    const instructions = name === "codex" ? params.developerInstructions : params._meta.antigravity.systemPrompt.append
    expect(instructions).toStartWith("You are Skyra")
    expect(instructions).toContain(`This chat is a lesson in the learner's subject "Chemistry". These are the files in its folder:\n- chem lesson.pdf (2 pages)\n- notes.txt\n\nRead a file with read_pages`)
    expect(instructions).not.toContain(folder)
    expect(instructions).not.toContain("Read tool")
    expect(instructions).toContain("When you write Arabic, address the learner in the masculine (اكتب، أجب), every time, unless they ask otherwise.")
    expect(instructions).toContain("once they write Egyptian, answer in simple Egyptian")
    if (name === "codex") expect(params.model).toBeUndefined()
    else expect(sent(h.home, "session/set_config_option")).toEqual([])
    expect(h.logs.join("")).toContain(`start c1 ${name} default effort default`)
    const listed = await fetch(mcpServer(h).url, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json, text/event-stream", authorization: mcpServer(h).auth },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
    }).then(r => r.json())
    expect(listed.result.tools.map((t: any) => t.name)).toEqual(["note_place", "show_scene", "ask_exercise", "work_example", "mark_pad", "mark_photo", "remember", "set_language", "limn_lines", "propose_cards", "plan_lesson", "next_lesson", "crop_figure", "read_pages", "find_files"])
    expect(chatErrors(h)).toEqual([])
  })

  test("models come from the agent itself, without a turn", async () => {
    const h = startHelper(name)
    const listed = await h.waitFor(m => m.type === "models" && m.provider === name)
    expect(listed.models).toEqual(
      name === "codex"
        ? [
            { id: "gpt-fake", name: "GPT-Fake", efforts: ["low", "medium", "high"], defaultEffort: "medium" },
            { id: "gpt-mini", name: "GPT-Mini", efforts: [], defaultEffort: "none" },
          ]
        : [
            { id: "gemini-fake", name: "Gemini Fake", efforts: ["low", "high"], defaultEffort: "high" },
            { id: "gemini-other", name: "Gemini Other", efforts: [], defaultEffort: null },
          ],
    )
    expect(prompts(h)).toEqual([])
  })

  test("the chat's model and reasoning level reach the agent", async () => {
    const h = startHelper(name)
    await stateOf(h, name)
    await open(h, { model: name === "codex" ? "gpt-mini" : "gemini-other", effort: "low" })
    await turn(h, say("stream"))
    if (name === "codex") {
      expect(firstStart(h).model).toBe("gpt-mini")
      expect(sent(h.home, "turn/start").at(-1)).toMatchObject({ model: "gpt-mini", effort: "low" })
    } else {
      expect(sent(h.home, "session/set_config_option")).toEqual([
        { sessionId: "s-1", configId: "model", value: "gemini-other" },
        { sessionId: "s-1", configId: "thought_level", value: "low" },
      ])
    }
  })

  test("without a subject there is no read_pages", async () => {
    const h = startHelper(name)
    await open(h)
    if (name === "codex") expect(firstStart(h).config["mcp_servers.skyra"].enabled_tools).toEqual(["note_place", "show_scene", "ask_exercise", "work_example", "mark_pad", "mark_photo", "remember", "set_language", "limn_lines", "propose_cards"])
    expect(firstStart(h).developerInstructions ?? firstStart(h)._meta.antigravity.systemPrompt.append).not.toContain("read_pages")
  })

  test("a chat beside a review card can rewrite it but not plan a lesson", async () => {
    const h = startHelper(name)
    await open(h, { review: "card" })
    if (name === "codex") expect(firstStart(h).config["mcp_servers.skyra"].enabled_tools).toEqual(["show_scene", "ask_exercise", "work_example", "remember", "set_language", "limn_lines", "rewrite_card"])
    await turn(h, say("<draft_card>\n</draft_card>\n\nwhy ice floats"))
    expect(prompts(h).at(-1)[0].text).toContain("Call rewrite_card once with one card")
  })

  test("a reply streams the way Claude's does", async () => {
    const h = startHelper(name)
    await open(h)
    const events = await turn(h, say("stream"))
    expect(shape(events)).toEqual(["Hel", "lo", "drawing", "\n\n", "World", "done"])
    expect(events.at(-1)).toEqual({ type: "done", chat: "c1", session })
  })

  test("scenes, exercises, places and notes come through Skyra's tools", async () => {
    const h = startHelper(name)
    const memory = join(tempDir("skyra-main-notes-"), "memory.md")
    await open(h, { memory })
    const events = await turn(
      h,
      say(
        tools(
          { call: "show_scene", args: { teach: "Drag the point.", limn: scene, title: "Slope" } },
          { call: "note_place", args: { topic: "Slopes" } },
          { call: "remember", args: { notes: "Likes pictures." } },
          { call: "ask_exercise", args: { teach: "Three beats two.", limn: quiz } },
          { say: "Codex teaches here." },
        ),
      ),
    )
    const after = name === "codex" ? ["\n\n", "Codex teaches here.", "exercise"] : ["exercise"]
    expect(shape(events)).toEqual(["drawing", "Drag the point.", "scene", "place", "drawing", "Three beats two.", ...after, "done"])
    const shown = events.find(m => m.type === "scene")
    expect(shown).toEqual({ type: "scene", chat: "c1", scene: expect.objectContaining({ space: { type: "plane", xDomain: [-1, 3], yDomain: [-1, 9] } }), title: "Slope" })
    expect(events.find(m => m.type === "place")).toEqual({ type: "place", chat: "c1", topic: "Slopes" })
    expect(events.find(m => m.type === "exercise")).toEqual({
      type: "exercise",
      chat: "c1",
      exercise: { kind: "quiz", options: expect.arrayContaining([{ text: "3" }, { text: "2" }]), correct: expect.any(Number), prompt: "Which is bigger?", hints: [], skill: "comparing numbers" },
    })
    expect(readFileSync(memory, "utf8").trim()).toBe("Likes pictures.")
  })

  const kepler = ["Kepler's first law", "Kepler's second law", "Kepler's third law"]
  const plan = (title: string, concepts: string[]) => ({ call: "plan_lesson", args: { title, concepts } })
  const lastResult = (h: Helper) => toolResults(h).at(-1).result

  test("a card always shows its teaching above it, and is sent back when it has none", async () => {
    const h = startHelper(name)
    await open(h)
    const ask = (teach: string, limn = quiz) => ({ call: "ask_exercise", args: { teach, limn } })
    const shown = await turn(h, say(tools(ask("Three is one more than two."))))
    expect(shape(shown)).toEqual(["drawing", "Three is one more than two.", "exercise", "done"])
    expect(lastResult(h).content[0].text).toBe("Shown under your text. The learner sees it now, so don't send it again. Their answer comes back as your next message. End your turn here, one short line at most.")
    const bare = await turn(h, say(tools(ask(" "), ask(" "))))
    expect(bare.filter(m => m.type === "exercise")).toHaveLength(0)
    expect(lastResult(h)).toEqual(refusal("teach is empty, so the learner would see a bare card. Put the teaching this card checks in teach, then call ask_exercise again."))
    const cold = await turn(h, say(tools({ call: "ask_exercise", args: { teach: "", limn: quiz, recall: true } })))
    expect(cold.find(m => m.type === "exercise")).toMatchObject({ recall: true })
    const probed = await turn(h, say(tools({ call: "ask_exercise", args: { teach: "", limn: quiz, probe: true } })))
    expect(probed.find(m => m.type === "exercise")).toMatchObject({ probe: true })
    const both = await turn(h, say(tools({ call: "ask_exercise", args: { teach: "Guess.", limn: quiz, probe: true, guess: true } })))
    expect(both.filter(m => m.type === "exercise")).toHaveLength(0)
    expect(lastResult(h)).toEqual(refusal("A quick check is its own kind of question. Send it with probe alone, without guess or recall."))
    const fixed = await turn(h, say(tools(ask("Compare them.", "quiz {"), ask("Compare them again."))))
    expect(shape(fixed)).toEqual(["drawing", "Compare them.", "drawing", "exercise", "done"])
  })

  test("a worked solution comes with its teaching, one card a turn", async () => {
    const h = startHelper(name)
    await open(h)
    const limn = `worked "Solve $2x = 8$." {\n  step "2x = 8"\n  step "x = 4" { why: "Halve both sides." }\n}`
    const work = (args: object) => ({ call: "work_example", args: { teach: "Two of them make eight.", limn, skill: "Linear equations", ...args } })
    const shown = await turn(h, say(tools(work({}), { call: "ask_exercise", args: { teach: "Again.", limn: quiz } })))
    expect(shape(shown).filter(part => part === "exercise")).toHaveLength(1)
    expect(shape(shown).slice(0, 2)).toEqual(["drawing", "Two of them make eight."])
    expect(shown.find(m => m.type === "exercise")).toEqual({ type: "exercise", chat: "c1", exercise: { kind: "worked", prompt: "Solve $2x = 8$.", skill: "Linear equations", hints: [], steps: [{ tex: "2x = 8" }, { tex: "x = 4", why: "Halve both sides." }] } })
    expect(lastResult(h)).toEqual(refusal("The learner already has an exercise card from this turn. End your turn now."))
    const bare = await turn(h, say(tools(work({ teach: " " }), work({ blanks: [{ step: 3, wrong: [{ line: "x = 6", why: "No." }] }] }))))
    expect(bare.filter(m => m.type === "exercise")).toHaveLength(0)
    expect(lastResult(h)).toEqual(refusal("There is no step 3 to leave blank. The solution has 2 steps."))
  })

  test("the learner's pronouns reach the prompt", async () => {
    const h = startHelper(name)
    await open(h, { pronouns: "they" })
    const instructions = name === "codex" ? firstStart(h).developerInstructions : firstStart(h)._meta.antigravity.systemPrompt.append
    expect(instructions).toContain("The learner's pronouns are they/them. When you write Arabic, address them in the plural (اكتبوا، أجيبوا), every time.")
  })

  test("a lesson plan reaches the app, and a re-plan keeps earned concepts in their place", async () => {
    const h = startHelper(name)
    await open(h, { folder: makeSubject(), field: "chemistry", plan: { title: "Orbits", concepts: [{ name: kepler[0], earned: true }, { name: kepler[1] }, { name: kepler[2] }] } })
    const dropped = await turn(h, say(tools(plan("Orbits", kepler.slice(1).concat(["Orbital speed"])))))
    expect(dropped.filter(m => m.type === "planned")).toEqual([])
    expect(lastResult(h)).toEqual({ content: [{ type: "text", text: `The learner already earned "${kepler[0]}". Earned concepts stay in the plan, so keep it in the list.` }], isError: true })
    const events = await turn(h, say(tools({ say: "Here is the plan." }, plan("Orbits and speed", ["kepler's  FIRST law", kepler[2], "Orbital speed"]), { say: "First, ellipses." })))
    expect(shape(events)).toEqual(["Here is the plan.", "planned", "\n\n", "First, ellipses.", "done"])
    expect(events.find(m => m.type === "planned")).toEqual({
      type: "planned",
      chat: "c1",
      plan: { title: "Orbits and speed", concepts: [{ name: kepler[0] }, { name: kepler[1], dropped: true }, { name: kepler[2] }, { name: "Orbital speed" }] },
    })
    h.write({ type: "plan", chat: "c1", plan: { title: "Orbits and speed", concepts: [{ name: kepler[0], earned: true }, { name: kepler[1], dropped: true }, { name: kepler[2], earned: true }, { name: "Orbital speed", earned: true }] } })
    const back = await turn(h, say(tools(plan("Orbits and speed", [kepler[0], kepler[1], kepler[2], "Orbital speed"]))))
    expect(back.find(m => m.type === "planned").plan.concepts).toEqual([{ name: kepler[0] }, { name: kepler[1] }, { name: kepler[2] }, { name: "Orbital speed" }])
    await turn(h, say(tools(plan("Orbits and speed", [kepler[0], kepler[2], "Orbital speed"]))))
    expect(lastResult(h).content[0].text).toStartWith("Saved. Every concept in the plan is earned, so the lesson is done.")
  })

  test("plan_lesson refuses a plan without a title, too few or too many concepts, and a concept twice", async () => {
    const h = startHelper(name)
    await open(h, { folder: makeSubject(), field: "chemistry" })
    const tries: [string, string[], string][] = [
      [" ", kepler, "Give the lesson a short title."],
      ["Orbits", kepler.slice(0, 2), "A plan has 3 to 12 concepts. You gave 2."],
      ["Orbits", Array.from({ length: 13 }, (_, i) => `Concept ${i + 1}`), "A plan has 3 to 12 concepts. You gave 13."],
      ["Orbits", [...kepler, " Kepler's Third  law"], `"Kepler's Third  law" is in the plan twice. Give each concept once.`],
      ["Orbits", [...kepler, "  "], "Every concept needs a name."],
    ]
    for (const [title, concepts, refusal] of tries) {
      const events = await turn(h, say(tools(plan(title, concepts))))
      expect(events.filter(m => m.type === "planned")).toEqual([])
      expect(lastResult(h)).toEqual({ content: [{ type: "text", text: refusal }], isError: true })
    }
  })

  test("next_lesson needs a plan, then shows its card last and ends the turn", async () => {
    const h = startHelper(name)
    await open(h, { folder: makeSubject(), field: "chemistry" })
    const early = await turn(h, say(tools({ call: "next_lesson", args: { title: "Tides" } })))
    expect(early.filter(m => m.type === "next")).toEqual([])
    expect(lastResult(h).isError).toBe(true)
    const first = await turn(h, say(tools({ say: "I read it." }, plan("Orbits", kepler), { say: "First, ellipses." })))
    expect(shape(first)).toEqual(["I read it.", "planned", "First, ellipses.", "done"])
    const events = await turn(h, say(tools({ say: "That was the whole lesson." }, { call: "next_lesson", args: { title: " Tides " } }, { say: "This never shows." })))
    expect(shape(events)).toEqual(["That was the whole lesson.", "next", "done"])
    expect(events.find(m => m.type === "next")).toEqual({ type: "next", chat: "c1", title: "Tides" })
  })

  const exam = { difficulty: "hard", scope: "chapter 1", count: 3 }
  const mark = (number: number, result: string, concept = `Idea ${number}`, explain = result === "right" ? "" : "Here is why.") => ({ call: "mark_question", args: { number, concept, result, ...(explain ? { explain } : {}) } })
  const refusal = (text: string) => ({ content: [{ type: "text", text }], isError: true })

  test("an exam chat gets the exam prompt and the exam tools in place of the lesson plan", async () => {
    const h = startHelper(name)
    await open(h, { folder: makeSubject(), name: "Chemistry", field: "chemistry", exam })
    const instructions = name === "codex" ? firstStart(h).developerInstructions : firstStart(h)._meta.antigravity.systemPrompt.append
    expect(instructions).toStartWith("You are Skyra, a calm examiner.")
    expect(instructions).toContain(`It covers "chapter 1".`)
    expect(instructions).toContain("Its level is Hard.")
    expect(instructions).toContain(`This chat is an exam in the learner's subject "Chemistry". These are the files in its folder:\n- chem lesson.pdf (2 pages)`)
    expect(instructions).not.toContain("plan_lesson")
    const listed = await fetch(mcpServer(h).url, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json, text/event-stream", authorization: mcpServer(h).auth },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
    }).then(r => r.json())
    expect(listed.result.tools.map((t: any) => t.name)).toEqual(["note_place", "show_scene", "ask_exercise", "mark_pad", "mark_photo", "remember", "set_language", "limn_lines", "mark_question", "finish_exam", "crop_figure", "read_pages", "find_files"])
  })

  test("mark_question takes each question once and in order, and the app hears each mark", async () => {
    const h = startHelper(name)
    await open(h, { exam })
    const tries: [object, string][] = [
      [mark(2, "right"), "Question 1 isn't marked yet. Mark each question once, in order, right after its answer."],
      [mark(1, "right", " "), "Name the concept the question tests."],
    ]
    for (const [call, text] of tries) {
      const events = await turn(h, say(tools(call)))
      expect(events.filter(m => m.type === "exam_mark")).toEqual([])
      expect(lastResult(h)).toEqual(refusal(text))
    }
    const events = await turn(h, say(tools(mark(1, "right", " Ionic bonds "), { say: "Right." })))
    expect(shape(events)).toEqual(["exam_mark", "Right.", "done"])
    expect(events[0]).toEqual({ type: "exam_mark", chat: "c1", number: 1, total: 3, result: "right", concept: "Ionic bonds" })
    expect(lastResult(h).content[0].text).toBe("Marked. Say it is right in one short line at most. Then ask question 2 of 3.")
    await turn(h, say(tools(mark(1, "wrong"))))
    expect(lastResult(h)).toEqual(refusal("Question 1 is already marked. Question 2 is the one to mark next."))
    await turn(h, say(tools(mark(4, "wrong"))))
    expect(lastResult(h)).toEqual(refusal("This exam has 3 questions. Question 2 is the one to mark next."))
    await turn(h, say(tools(mark(2, "partly"))))
    expect(lastResult(h).content[0].text).toBe("Marked, and the learner sees your explanation under it. A scene can follow if it helps. Then ask question 3 of 3.")
  })

  test("finish_exam waits for the last mark, then shows the results once and ends the turn", async () => {
    const h = startHelper(name)
    await open(h, { folder: makeSubject(), field: "chemistry", exam })
    await turn(h, say(tools(mark(1, "right"), { call: "finish_exam", args: { weak: [] } })))
    expect(lastResult(h)).toEqual(refusal("1 of 3 questions are marked. Call finish_exam after you mark the last one."))
    await turn(h, say(tools(mark(2, "wrong"))))
    expect(lastResult(h).content[0].text).toBe("Marked, and the learner sees your explanation under it. A scene can follow if it helps. Then ask question 3 of 3.")
    const events = await turn(h, say(tools(mark(3, "partly"), { call: "finish_exam", args: { weak: [" Idea 2 ", "Idea 3", " "] } }, { say: "This never shows." })))
    expect(shape(events)).toEqual(["exam_mark", "Here is why.", "exam_done", "done"])
    expect(toolResults(h).at(-2).result.content[0].text).toBe("Marked, and the learner sees your explanation under it. A scene can follow if it helps. Then call finish_exam, since that was the last question.")
    expect(events.find(m => m.type === "exam_done")).toEqual({ type: "exam_done", chat: "c1", right: 1, partly: 1, total: 3, weak: ["Idea 2", "Idea 3"] })
    await turn(h, say(tools({ call: "finish_exam", args: { weak: [] } })))
    expect(lastResult(h)).toEqual(refusal("The exam is already finished."))
    await turn(h, say(tools(mark(3, "right"))))
    expect(lastResult(h)).toEqual(refusal("The exam is finished. Answer the learner in a few lines."))
  })

  test("an exam card gets one place in the exam, no hints and no guess", async () => {
    const h = startHelper(name)
    await open(h, { exam })
    const hinted = quiz.replace("  * \"3\"", "  hint \"Count them.\"\n  * \"3\"")
    const events = await turn(h, say(tools({ call: "ask_exercise", args: { limn: hinted, number: 5, total: 9 } })))
    expect(events.find(m => m.type === "exercise")).toMatchObject({ exercise: { hints: [] }, number: 1, total: 3 })
    const guessed = await turn(h, say(tools({ call: "ask_exercise", args: { limn: quiz, guess: true } })))
    expect(guessed.filter(m => m.type === "exercise")).toEqual([])
    expect(lastResult(h)).toEqual(refusal("An exam has no guesses. Ask the question as a card without guess."))
  })

  test("a partly or wrong mark carries its explanation, shown right under the mark", async () => {
    const h = startHelper(name)
    await open(h, { exam: { ...exam, count: 2 } })
    const bare = await turn(h, say(tools(mark(1, "wrong", "Idea 1", " "))))
    expect(bare.filter(m => m.type === "exam_mark")).toEqual([])
    expect(lastResult(h)).toEqual(refusal("A partly or wrong mark needs explain: the concept they missed, then the question solved step by step. The learner sees it under the mark."))
    const taught = await turn(h, say(tools(mark(1, "wrong", "Idea 1", " The idea, then 1. and 2. "), { call: "show_scene", args: { limn: scene } }, { call: "ask_exercise", args: { limn: quiz } })))
    expect(shape(taught)).toEqual(["exam_mark", "The idea, then 1. and 2.", "drawing", "scene", "drawing", "exercise", "done"])
  })

  test("a reopened exam goes on from the marks the app kept", async () => {
    const h = startHelper(name)
    await open(h, { exam: { ...exam, marks: [{ number: 1, result: "right", concept: "Idea 1" }, { number: 2, result: "wrong", concept: "Idea 2" }] } })
    await turn(h, say(tools(mark(2, "right"))))
    expect(lastResult(h)).toEqual(refusal("Question 2 is already marked. Question 3 is the one to mark next."))
    const events = await turn(h, say(tools(mark(3, "right"), { call: "finish_exam", args: { weak: ["Idea 2"] } })))
    expect(events.find(m => m.type === "exam_done")).toEqual({ type: "exam_done", chat: "c1", right: 2, partly: 0, total: 3, weak: ["Idea 2"] })
  })

  test("a reopened finished exam doesn't finish again", async () => {
    const h = startHelper(name)
    const marks = [1, 2, 3].map(number => ({ number, result: "right", concept: `Idea ${number}` }))
    await open(h, { exam: { ...exam, marks, finished: true } })
    const events = await turn(h, say(tools({ call: "finish_exam", args: { weak: [] } })))
    expect(lastResult(h)).toEqual(refusal("The exam is already finished."))
    expect(events.some(m => m.type === "exam_done")).toBe(false)
  })

  test("a broken scene goes back to the agent and nothing reaches the app", async () => {
    const h = startHelper(name)
    await open(h)
    const events = await turn(h, say(tools({ call: "show_scene", args: { limn: "scene plane { nonsense" } })))
    expect(events.filter(m => m.type === "scene")).toEqual([])
    expect(toolResults(h)[0].result.isError).toBe(true)
  })

  test("read_pages reads a file in the subject folder and the app hears which page", async () => {
    const h = startHelper(name)
    await open(h, { folder: makeSubject(), field: "chemistry" })
    const events = await turn(h, say(tools({ call: "read_pages", args: { file: "chem lesson.pdf", pages: "2" } }, { call: "read_pages", args: { file: "notes.txt" } })))
    expect(events.filter(m => m.type === "reading")).toEqual([{ type: "reading", chat: "c1", page: 2, last: 2 }])
    const [first, second] = toolResults(h)
    expect(first.result.content[0]).toEqual({ type: "text", text: "Page 2 of chem lesson.pdf." })
    expect(first.result.content[1].type).toBe("image")
    expect(second.result.content).toEqual([{ type: "text", text: "Atoms first." }])
  })

  test("each chat keeps its own notes file", async () => {
    const h = startHelper(name)
    const subject = join(makeSubject(), ".skyra", "memory.md")
    const free = join(tempDir("skyra-main-notes-"), "memory.md")
    writeFileSync(free, "Likes pictures.")
    for (const [chat, memory] of [["c1", subject], ["c2", free]]) {
      h.write({ type: "open", chat, cwd: "/tmp", provider: name, memory })
      await h.waitFor(m => m.chat === chat && m.type === "ready")
    }
    const starts = name === "codex" ? sent(h.home, "thread/start").map(p => p.developerInstructions) : sent(h.home, "session/new").filter(p => p.mcpServers.length).map(p => p._meta.antigravity.systemPrompt.append)
    expect(starts[0]).toContain("Your notes about this learner, from earlier chats:\n(none yet)")
    expect(starts[1]).toContain("<notes>\nLikes pictures.\n</notes>")
    await turn(h, say(tools({ call: "remember", args: { notes: "Mixes up sin and cos." } })))
    expect(readFileSync(subject, "utf8")).toBe("Mixes up sin and cos.\n")
    expect(readFileSync(free, "utf8")).toBe("Likes pictures.")
  })

  test("check_pad sends the pen image as an image block", async () => {
    const h = startHelper(name)
    await open(h)
    const image = join(tempDir("skyra-main-pad-"), "c1.pad.png")
    writeFileSync(image, "fake png bytes")
    const text = tools({ say: "I read your working on the pad." }, { call: "mark_pad", args: { line: 2 } }, { say: "Fix that line." })
    const events = await turn(h, { type: "check_pad", text, image, lines: 3 })
    expect(shape(events)).toEqual(["I read your working on the pad.", "pad", "Fix that line.", "done"])
    expect(events.find(m => m.type === "pad")).toEqual({ type: "pad", chat: "c1", wrong: 2 })
    const note = `${text}\n\n<pad_check>The learner pressed Check my work. Their pad is attached, 3 lines numbered in grey on the left.</pad_check>`
    const data = Buffer.from("fake png bytes").toString("base64")
    expect(prompts(h).at(-1)).toEqual([
      { type: "text", text: note },
      name === "codex" ? { type: "image", url: `data:image/png;base64,${data}` } : { type: "image", data, mimeType: "image/png" },
    ])
  })

  test("a photo of the working goes in as an image, and its wrong line can be boxed once", async () => {
    const h = startHelper(name)
    await open(h)
    const box = [0.1, 0.4, 0.7, 0.55]
    const text = tools({ say: "I read your working." }, { call: "mark_photo", args: { box } }, { say: "Look at that line." })
    const events = await turn(h, { ...say(text), photo: { data: "/9j/AAAA", working: true } })
    expect(shape(events)).toEqual(["I read your working.", "photo_mark", "\n\n", "Look at that line.", "done"])
    expect(events.find(m => m.type === "photo_mark")).toEqual({ type: "photo_mark", chat: "c1", box })
    expect(prompts(h).at(-1)).toEqual([
      { type: "text", text: `${text}\n\n${workingPhoto}\n\n${unsetLanguage}` },
      name === "codex" ? { type: "image", url: "data:image/jpeg;base64,/9j/AAAA" } : { type: "image", data: "/9j/AAAA", mimeType: "image/jpeg" },
    ])
    const later = await turn(h, { ...say(tools({ say: "Hm." }, { call: "mark_photo", args: { box } })), language: "en", photo: { data: "/9j/AAAA", working: false } })
    expect(later.filter(m => m.type === "photo_mark")).toEqual([])
    expect(JSON.stringify(prompts(h).at(-1))).not.toContain("no language yet")
    expect(toolResults(h).at(-1).result.isError).toBe(true)
  })

  test("check_pad sends typed working as text, and the next turn can't mark the pad", async () => {
    const h = startHelper(name)
    await open(h)
    const text = tools({ say: "I read your working on the pad." }, { call: "mark_pad", args: { line: 1 } })
    const events = await turn(h, { type: "check_pad", text, typed: "1. x = 2\n2. y = 3", lines: 2 })
    expect(events.find(m => m.type === "pad")).toEqual({ type: "pad", chat: "c1", wrong: 1 })
    expect(prompts(h).at(-1)).toEqual([{ type: "text", text: `${text}\n\n<pad_check>The learner pressed Check my work. They typed their working on the pad, 2 lines, numbered:\n1. x = 2\n2. y = 3</pad_check>` }])
    const later = await turn(h, say(tools({ say: "Hm." }, { call: "mark_pad", args: { line: 1 } })))
    expect(later.filter(m => m.type === "pad")).toEqual([])
    expect(toolResults(h).at(-1).result).toEqual({ content: [{ type: "text", text: "There is no pad to mark. Only call mark_pad in your reply to Check my work." }], isError: true })
  })

  test("every turn names the chat's language to the agent", async () => {
    const h = startHelper(name)
    await open(h)
    await turn(h, { ...say("stream"), language: "ar" })
    expect(prompts(h).at(-1)).toEqual([{ type: "text", text: "<lesson_language>Arabic</lesson_language>\n\nstream" }])
    await turn(h, { type: "check_pad", text: "", typed: "1. x = 2", lines: 1, language: "ar" })
    expect(prompts(h).at(-1)[0].text).toStartWith("<lesson_language>Arabic</lesson_language>\n\n<pad_check>")
    await turn(h, { ...say("stream"), language: "ar", notation: "ar" })
    expect(prompts(h).at(-1)).toEqual([{ type: "text", text: "<lesson_language>Arabic</lesson_language>\n<math_notation>arabic</math_notation>\n\nstream" }])
  })

  test("a missed card or a lost learner comes with a note to show it", async () => {
    const h = startHelper(name)
    await open(h)
    const missed = `<exercise_result>{"skill":"Mole ratio","result":"out_of_tries","answers":["3","8"],"hints_seen":0}</exercise_result>`
    await turn(h, say(missed))
    expect(prompts(h).at(-1)[0].text).toEndWith(`${missed}\n\n<teaching_note>They missed this card. Before any new card, show the step they missed, in a scene set to their answer if the idea has a shape.</teaching_note>`)
    await turn(h, say("مش فاهم حاجة"))
    expect(prompts(h).at(-1)[0].text).toEndWith("with one concrete case they can see or count, then one small card.</teaching_note>")
    await turn(h, say(`<exercise_result>{"guess":"a","matches_your_answer":false}</exercise_result>`))
    expect(prompts(h).at(-1)[0].text).toEndWith("<teaching_note>Their guess was off. If the idea has a shape, the scene that shows why comes next.</teaching_note>")
    await turn(h, say(`<exercise_result>{"skill":"Mole ratio","result":"right","answers":["6"],"hints_seen":0}</exercise_result>`))
    expect(prompts(h).at(-1)[0].text).not.toContain("<teaching_note>")
  })

  test("a finished plan, past lessons and a review card come with the card note", async () => {
    const h = startHelper(name)
    await open(h)
    await turn(h, say(`<exercise_result>{"skill":"Mole ratio","result":"right","answers":["6"],"hints_seen":0,"new_star":true,"plan_complete":true}</exercise_result>`))
    expect(prompts(h).at(-1)[0].text).toContain("<teaching_note>The lesson's plan is complete, but don't wrap up yet.")
    expect(prompts(h).at(-1)[0].text).toContain("work it on the pad and press Check my work")
    expect(prompts(h).at(-1)[0].text).toContain("After your wrap-up, call propose_cards")
    expect(prompts(h).at(-1)[0].text).toContain("How to write review cards:")
    await turn(h, say(`<past_lessons>\nLesson "Moles" (id abc). Concepts: Mole ratio.\n</past_lessons>\n\nMake review cards for my past lessons.`))
    expect(prompts(h).at(-1)[0].text).toContain("each with lesson: set to its id.\nHow to write review cards:")
    await turn(h, say(`<review_card>\nQuestion: Why?\nAnswer: Because.\n</review_card>\n\nwhy though`))
    expect(prompts(h).at(-1)[0].text).toContain("the card is unclear or wrong, call rewrite_card.\nHow to write review cards:")
  })

  test("a new lesson with concepts to recall comes with the note on how to ask them", async () => {
    const h = startHelper(name)
    await open(h)
    await turn(h, say(`<lesson_start>The learner pressed Start on "Moles".</lesson_start>\n\n<recall>\n"Ohm's law", from the lesson "Circuits"\n</recall>`))
    expect(prompts(h).at(-1)[0].text).toContain("<teaching_note>Before this lesson, check what stayed from the earlier ones.")
  })

  test("a language subject gets no note to show a scene", async () => {
    const h = startHelper(name)
    await open(h, { field: "languages" })
    await turn(h, say(`<exercise_result>{"skill":"Ser or estar","result":"out_of_tries","answers":["es"],"hints_seen":0}</exercise_result>`))
    expect(prompts(h).at(-1)[0].text).not.toContain("<teaching_note>")
  })

  test("set_language switches the chat and tells the app", async () => {
    const h = startHelper(name)
    await open(h)
    const events = await turn(h, { ...say(tools({ call: "set_language", args: { language: "ar" } })), language: "en" })
    expect(events.find(m => m.type === "language")).toEqual({ type: "language", chat: "c1", language: "ar" })
    await turn(h, say("stream"))
    expect(prompts(h).at(-1)).toEqual([{ type: "text", text: "<lesson_language>Arabic</lesson_language>\n\nstream" }])
  })

  test("stop ends the turn without an error and the next turn works", async () => {
    const h = startHelper(name)
    await open(h)
    const from = h.events.length
    h.write({ chat: "c1", ...say("slow") })
    await h.since(from, m => m.delta === "Hel")
    h.write({ type: "stop", chat: "c1" })
    await h.since(from, m => m.type === "done")
    expect(shape(h.events.slice(from))).toEqual(["Hel", "done"])
    expect(shape(await turn(h, say("stream")))).toEqual(["Hel", "lo", "drawing", "\n\n", "World", "done"])
  })

  test("a second send waits until the first turn is done", async () => {
    const h = startHelper(name)
    await open(h)
    const from = h.events.length
    h.write({ chat: "c1", ...say(tools({ say: "one" }, { wait: 300 }, { say: "two" })) })
    h.write({ chat: "c1", ...say(tools({ say: "three" })) })
    await h.since(from, m => m.type === "done" && h.events.slice(from).filter(e => e.type === "done").length === 2)
    expect(shape(h.events.slice(from)).filter(part => part !== "\n\n")).toEqual(["one", "two", "done", "three", "done"])
    expect(prompts(h)).toHaveLength(2)
  })

  test("close ends the session and its token stops working", async () => {
    const h = startHelper(name)
    await open(h)
    const server = mcpServer(h)
    const { cwd } = spawns(h).at(-1)
    expect(existsSync(cwd)).toBe(true)
    expect((await callTool(server, "note_place", { topic: "x" })).content).toEqual([{ type: "text", text: "Saved." }])
    h.write({ type: "close", chat: "c1" })
    await Bun.sleep(200)
    expect(await callTool(server, "note_place", { topic: "x" })).toEqual({ status: 401 })
    expect(existsSync(cwd)).toBe(false)
    expect(shape(await turn(h, say("stream")))).toEqual(["error", "done"])
    expect(h.of("error").at(-1)).toMatchObject({ chat: "c1", kind: "unknown" })
  })

  test("a pad image that can't be read ends the turn with one error and done", async () => {
    const h = startHelper(name)
    await open(h)
    expect(shape(await turn(h, { type: "check_pad", text: "", image: "/nonexistent/c1.pad.png", lines: 2 }))).toEqual(["error", "done"])
    expect(prompts(h)).toEqual([])
  })

  test("hello asks whether it's signed in without a turn and leaves nothing running", async () => {
    const h = startHelper(name)
    await stateOf(h, name)
    const asked = name === "codex" ? sent(h.home, "account/read") : sent(h.home, "session/new")
    expect(asked).toHaveLength(1)
    if (name === "agy") expect(asked[0].mcpServers).toEqual([])
    else expect(sent(h.home, "thread/start")).toEqual([])
    expect(prompts(h)).toEqual([])
    expect(existsSync(spawns(h)[0].cwd)).toBe(false)
    expect(chatErrors(h)).toEqual([])
  })

  test("signed out: hello says so, open stays cold, a send goes out as Claude's does", async () => {
    const h = startHelper(name, { signedOut: true })
    expect(await stateOf(h, name)).toEqual(hello(h, false))
    expect(h.of("models").filter(m => m.provider === name)).toEqual([])
    h.write({ type: "open", chat: "c1", cwd: "/tmp", provider: name })
    await Bun.sleep(300)
    expect(h.events.filter(m => m.chat === "c1")).toEqual([])
    expect(spawns(h)).toHaveLength(1)
    const events = await turn(h, say("stream"))
    expect(events).toEqual([
      { type: "error", chat: "c1", kind: "signed_out", message: expect.any(String) },
      { type: "done", chat: "c1", session: null },
    ])
  })

  test(`sign in runs ${name}'s own login in Skyra's home, then hello says signed in`, async () => {
    const h = startHelper(name, { signedOut: true })
    await h.waitFor(m => m.type === "hello" && m.providers.length === 4)
    const from = h.events.length
    h.write({ type: "signin", provider: name })
    expect((await h.since(from, m => m.type === "hello")).providers.find((p: any) => p.id === name)).toEqual(hello(h, true))
    await h.since(from, m => m.type === "models" && m.provider === name)
    const login = spawns(h).find(e => e.argv.includes(name === "codex" ? "login" : "--login"))
    expect(login.argv).toEqual(name === "codex" ? ["login"] : ["acp", "--login", "--gemini-dir", h.home, "--app-data-dir", "antigravity-acp"])
    if (name === "agy") expect(login.geminiHome).toBe(h.home)
    expect(await open(h)).toMatchObject({ type: "ready", chat: "c1" })
  })

  const failures: [string, string][] =
    name === "codex"
      ? [["limit", "limit"], ["unauthorized", "signed_out"], ["offline", "offline"], ["other", "unknown"]]
      : [["quota", "limit"], ["offline", "offline"], ["crash", "unknown"]]

  test.each(failures)("%s goes out as %s, then done", async (script, kind) => {
    const h = startHelper(name)
    await open(h)
    const events = await turn(h, say(script))
    const error = events.find(m => m.type === "error")
    expect(error).toMatchObject({ type: "error", chat: "c1", kind, message: expect.any(String) })
    if (kind === "limit") expect(error.resetsAt).toMatch(/^\d{4}-\d\d-\d\dT/)
    await Bun.sleep(300)
    expect(h.events.filter(m => m.chat && (m.type === "error" || m.type === "done")).map(m => m.type)).toEqual(["error", "done"])
  })

  test("without Claude, the chat's own agent names the chat in a session of its own", async () => {
    const h = startHelper(name)
    await stateOf(h, name)
    h.write({ type: "title", chat: "c9", provider: name, text: tools({ say: "“Adding fractions.”" }) })
    expect(await h.waitFor(m => m.type === "title")).toEqual({ type: "title", chat: "c9", title: "Adding fractions" })
    expect(h.events.filter(m => m.chat === "c9").map(m => m.type)).toEqual(["title"])
    expect(JSON.stringify(name === "codex" ? firstStart(h) : sent(h.home, "session/new"))).toContain("Reply with only its name")
  })

  test("a subject without a field asks the chat's agent for one before the lesson starts", async () => {
    const h = startHelper(name)
    await stateOf(h, name)
    await open(h, { folder: makeSubject(), name: "Year 12" })
    const starts = name === "codex" ? sent(h.home, "thread/start") : sent(h.home, "session/new").filter(p => p.mcpServers.length)
    expect(JSON.stringify(starts[0])).toContain("The fields are: maths, physics, chemistry")
    expect(JSON.stringify(prompts(h)[0])).toContain("Subject: Year 12\\nFiles:\\nchem lesson.pdf (2 pages)\\nnotes.txt")
    expect(JSON.stringify(starts.at(-1))).toContain("You are Skyra")
    expect(h.logs.join("")).toContain("field c1 unclear")
    expect(h.events.filter(m => m.type === "field")).toEqual([])
  })

  test("the namer can't run a tool", async () => {
    const h = startHelper(name)
    await stateOf(h, name)
    h.write({ type: "title", chat: "c9", provider: name, text: "stream" })
    while (!/lock breach|denied/.test(h.logs.join(""))) await Bun.sleep(20)
    await Bun.sleep(300)
    expect(toolResults(h)).toEqual([])
    expect(h.events.filter(m => m.chat === "c9" && m.type !== "title")).toEqual([])
  })

  test(`no_${name} on open when it isn't installed`, async () => {
    const h = startHelper(name, {}, { [name === "codex" ? "SKYRA_CODEX" : "SKYRA_AGY"]: "/nonexistent" })
    expect(await stateOf(h, name)).toEqual({ id: name, path: null, version: null, signedIn: false })
    expect(await open(h)).toEqual({ type: "error", chat: "c1", kind: `no_${name}`, message: `${name} not found` })
    expect(await turn(h, say("stream"))).toEqual([
      { type: "error", chat: "c1", kind: `no_${name}`, message: expect.any(String) },
      { type: "done", chat: "c1", session: null },
    ])
  })
})

test("a codex steer joins the running turn, the app hears when codex takes it, and done comes once", async () => {
  const h = startHelper("codex")
  await open(h)
  const from = h.events.length
  h.write({ chat: "c1", ...say("steerable") })
  await h.since(from, m => m.delta === "Hel")
  h.write({ type: "steer", chat: "c1", id: "s1", text: "Use apples instead" })
  await h.since(from, m => m.type === "done")
  expect(shape(h.events.slice(from))).toEqual(["Hel", "steered", "Use apples instead", "done"])
  expect(h.events.find(m => m.type === "steered")).toEqual({ type: "steered", chat: "c1", id: "s1" })
  expect(sent(h.home, "turn/steer")).toEqual([{ threadId: "thread-1", expectedTurnId: "turn-1", clientUserMessageId: "s1", input: [{ type: "text", text: "Use apples instead" }] }])
})

test("an agy steer goes in as a second prompt, is taken where the reply in flight ends, and done comes once", async () => {
  const h = startHelper("agy")
  await open(h)
  const from = h.events.length
  h.write({ chat: "c1", ...say("steerable") })
  await h.since(from, m => m.delta === "Hel")
  h.write({ type: "steer", chat: "c1", id: "s1", text: "Use apples instead" })
  await h.since(from, m => m.type === "done")
  expect(shape(h.events.slice(from))).toEqual(["Hel", "lo", "steered", "Use apples instead", "done"])
  expect(h.events.find(m => m.type === "steered")).toEqual({ type: "steered", chat: "c1", id: "s1" })
  expect(prompts(h).at(-1)).toEqual([{ type: "text", text: "Use apples instead" }])
  expect(chatErrors(h)).toEqual([])
})

test("an agy steer while the turn still boots is dropped, so the app sends it as the next turn", async () => {
  const h = startHelper("agy", { slowStart: 300 })
  h.write({ type: "open", chat: "c1", cwd: "/tmp", provider: "agy" })
  const from = h.events.length
  h.write({ chat: "c1", ...say("stream") })
  h.write({ type: "steer", chat: "c1", id: "s1", text: "too early" })
  await h.since(from, m => m.type === "done")
  expect(h.events.slice(from).some(m => m.type === "steered")).toBe(false)
  expect(prompts(h).flat().map((b: any) => b.text)).not.toContain("too early")
})

test("a steer that comes after its turn is dropped, so the app sends it as the next turn", async () => {
  const h = startHelper("codex")
  await open(h)
  await turn(h, say("stream"))
  const from = h.events.length
  h.write({ type: "steer", chat: "c1", id: "s1", text: "too late" })
  expect(shape(await turn(h, say("stream")))).toEqual(["Hel", "lo", "drawing", "\n\n", "World", "done"])
  expect(h.events.slice(from).some(m => m.type === "steered")).toBe(false)
  expect(sent(h.home, "turn/steer")).toEqual([])
})

test("hello lists every agent, Claude first and on its own", async () => {
  const h = startHelper(null)
  const first = await h.waitFor(m => m.type === "hello")
  expect(first.providers).toEqual([{ id: "claude", path: null, version: null, signedIn: false }])
  expect((await h.waitFor(m => m.type === "error")).kind).toBe("no_claude")
  await h.waitFor(m => m.type === "hello" && m.providers.length === 4)
  expect(h.of("hello").at(-1).providers).toEqual([
    { id: "claude", path: null, version: null, signedIn: false },
    { id: "codex", path: h.codex, version: "0.180.0", signedIn: true },
    { id: "agy", path: h.agy, version: "1.5.27", signedIn: true },
    { id: "api", path: "", version: null, signedIn: false },
  ])
})

test("open routes by provider, and a chat that names none is Claude", async () => {
  const h = startHelper(null)
  h.write({ type: "open", chat: "old", cwd: "/tmp", model: "sonnet" })
  h.write({ type: "open", chat: "new", cwd: "/tmp", provider: "codex", model: "gpt-fake" })
  h.write({ type: "open", chat: "gem", cwd: "/tmp", provider: "agy" })
  expect(await h.waitFor(m => m.chat === "old")).toEqual({ type: "error", chat: "old", kind: "no_claude", message: "claude not found" })
  await h.waitFor(m => m.type === "hello" && m.providers.length === 4)
  h.write({ type: "check", provider: "codex" })
  expect(await h.waitFor(m => m.chat === "new" && m.type === "ready")).toMatchObject({ session: "thread-1" })
  const from = h.events.length
  h.write({ type: "send", chat: "new", text: "stream" })
  h.write({ type: "send", chat: "old", text: "hi" })
  await h.since(from, m => m.chat === "new" && m.type === "done")
  expect(h.events.slice(from).filter(m => m.chat === "old").map(m => m.type === "error" ? m.kind : m.type)).toEqual(["no_claude", "done"])
  expect(h.events.filter(m => m.chat === "new").map(m => m.type)).toContain("text")
  expect(h.events.filter(m => m.chat === "gem" && m.type === "error")).toEqual([])
})

test("without claude, a send answers no_claude and done, and stop or close of that chat says nothing", async () => {
  const h = startHelper(null)
  await h.waitFor(m => m.type === "error")
  expect(await open(h, { provider: undefined })).toEqual({ type: "error", chat: "c1", kind: "no_claude", message: "claude not found" })
  expect(shape(await turn(h, say("hi")))).toEqual(["error", "done"])
  expect(h.of("error").at(-1)).toMatchObject({ chat: "c1", kind: "no_claude" })
  const from = h.events.length
  h.write({ type: "stop", chat: "c1" })
  h.write({ type: "close", chat: "c1" })
  h.write({ type: "check", provider: "claude" })
  await h.since(from, m => m.type === "hello")
  await Bun.sleep(200)
  expect(h.events.slice(from).filter(m => m.chat !== undefined)).toEqual([])
})

function fakeClaude(script: string) {
  const bin = tempDir("skyra-main-claude-")
  const claude = join(bin, "claude")
  writeFileSync(claude, `#!/bin/sh\necho "$@" >> "$0.calls"\n${script}\nexit 0\n`)
  chmodSync(claude, 0o755)
  return { claude, env: { PATH: `${bin}:/usr/bin:/bin` } }
}

test("with Claude, hello comes first and sign in runs claude's own login", async () => {
  const { claude, env } = fakeClaude(`if [ "$1" = "--version" ]; then echo "2.1.99 (Claude Code)"; fi
if [ "$1" = "auth" ] && [ "$2" = "status" ]; then echo '{"loggedIn":true}'; fi`)
  const h = startHelper(null, {}, env)
  expect(await h.waitFor(m => m.type === "hello")).toEqual({ type: "hello", providers: [{ id: "claude", path: claude, version: "2.1.99", signedIn: true }] })
  await h.waitFor(m => m.type === "hello" && m.providers.length === 4)
  const from = h.events.length
  h.write({ type: "signin", provider: "claude" })
  expect(await h.since(from, m => m.type === "hello")).toEqual({ type: "hello", providers: expect.arrayContaining([{ id: "claude", path: claude, version: "2.1.99", signedIn: true }]) })
  expect(readFileSync(`${claude}.calls`, "utf8")).toContain("auth login --claudeai\n")
  expect(chatErrors(h)).toEqual([])
  expect(sent(join(h.home, "../codex"), "turn/start")).toEqual([])
})

test("a chat whose folder is gone says so when the learner sends, and opens again once it is back", async () => {
  const h = startHelper("codex")
  await h.waitFor(m => m.type === "hello" && m.providers.length === 4)
  const folder = join(tempDir("skyra-main-gone-"), "Chemistry")
  h.write({ type: "open", chat: "c1", cwd: folder, folder, provider: "codex" })
  expect(shape(await turn(h, say("hi")))).toEqual(["error", "done"])
  expect(h.of("error").at(-1)).toMatchObject({ chat: "c1", kind: "folder_gone" })
  mkdirSync(folder)
  const from = h.events.length
  h.write({ type: "open", chat: "c1", cwd: folder, folder, provider: "codex" })
  expect(await h.since(from, m => m.chat === "c1" && (m.type === "ready" || m.type === "error"))).toMatchObject({ type: "ready" })
})

test("a look notices an agent installed after start, and checks it only then", async () => {
  const home = tempDir("skyra-main-home-")
  const h = startHelper(null, {}, { HOME: home, PATH: tempDir("skyra-main-path-") })
  await h.waitFor(m => m.type === "hello" && m.providers.length === 4)
  const before = h.events.length
  h.write({ type: "look" })
  await Bun.sleep(200)
  expect(h.events.slice(before)).toEqual([])
  const claude = join(home, ".local/bin/claude")
  mkdirSync(dirname(claude), { recursive: true })
  writeFileSync(claude, `#!/bin/sh\necho "$@" >> "$0.calls"\nif [ "$1" = "--version" ]; then echo "2.1.99 (Claude Code)"; fi\nexit 0\n`)
  chmodSync(claude, 0o755)
  const from = h.events.length
  h.write({ type: "look" })
  const found = await h.since(from, m => m.type === "hello")
  expect(found.providers.find((p: any) => p.id === "claude")).toEqual({ id: "claude", path: claude, version: "2.1.99", signedIn: false })
  h.write({ type: "look" })
  h.write({ type: "look" })
  await Bun.sleep(200)
  expect(readFileSync(`${claude}.calls`, "utf8").split("\n").filter(line => line === "--version")).toHaveLength(1)
})

test("a Claude chat gets its model and reasoning level", async () => {
  const { claude, env } = fakeClaude(`if [ "$1" = "--version" ]; then echo "2.1.99 (Claude Code)"; fi
if [ "$1" = "auth" ] && [ "$2" = "status" ]; then echo '{"loggedIn":true}'; fi`)
  const h = startHelper(null, {}, env)
  await h.waitFor(m => m.type === "hello")
  h.write({ type: "open", chat: "c1", cwd: "/tmp", provider: "claude", model: "haiku", effort: "low" })
  await h.waitFor(m => m.chat === "c1" && m.type === "error")
  const calls = readFileSync(`${claude}.calls`, "utf8").split("\n").find(line => line.includes("--model=haiku"))
  expect(calls).toContain("--effort=low")
  expect(h.logs.join("")).toContain("start c1 haiku effort low")
})

const talkingClaude = `if [ "$1" = "--version" ]; then echo "2.1.99 (Claude Code)"; exit 0; fi
if [ "$1" = "auth" ] && [ "$2" = "status" ]; then echo '{"loggedIn":true}'; exit 0; fi
exec "${process.execPath}" "${join(import.meta.dir, "fakes/claude.ts")}" "$@"`

for (const [script, kind, resetsAt] of [["limit", "limit", new Date(1797096000 * 1000).toISOString()], ["signed out", "signed_out", undefined]])
  test(`a Claude reply that stops on ${script} keeps its text, then one ${kind} note and one done`, async () => {
    const h = startHelper(null, {}, fakeClaude(talkingClaude).env)
    await h.waitFor(m => m.type === "hello")
    h.write({ type: "open", chat: "c1", cwd: "/tmp", provider: "claude", model: "haiku" })
    await h.waitFor(m => m.chat === "c1" && m.type === "ready")
    expect(shape(await turn(h, say(script!)))).toEqual(["Part of a reply", "error", "done"])
    expect(chatErrors(h)).toEqual([{ type: "error", chat: "c1", kind, message: expect.any(String), ...(resetsAt ? { resetsAt } : {}) }])
  })

test("with Claude signed in, Haiku names every chat, whatever agent the chat uses", async () => {
  const { claude, env } = fakeClaude(`if [ "$1" = "--version" ]; then echo "2.1.99 (Claude Code)"; fi
if [ "$1" = "auth" ] && [ "$2" = "status" ]; then echo '{"loggedIn":true}'; fi`)
  const h = startHelper("codex", {}, env)
  h.write({ type: "title", chat: "c9", provider: "codex", text: "Learner: what is a derivative" })
  expect(await h.waitFor(m => m.type === "title")).toEqual({ type: "title", chat: "c9", title: "" })
  expect(readFileSync(`${claude}.calls`, "utf8")).toContain("--model=haiku")
  expect(sent(h.home, "thread/start")).toEqual([])
})

test("a Claude chat gets an empty title when Claude isn't there", async () => {
  const h = startHelper(null)
  h.write({ type: "title", chat: "c9", provider: "claude", text: "Learner: what is a derivative" })
  expect(await h.waitFor(m => m.type === "title")).toEqual({ type: "title", chat: "c9", title: "" })
})

test("only the newest hello goes out, so a slow older check can't undo a newer one", async () => {
  const { claude, env } = fakeClaude(`if [ "$1" = "--version" ]; then echo "2.1.99 (Claude Code)"; fi
if [ "$1" = "auth" ] && [ "$2" = "status" ]; then
  if [ -f "$0.asked" ]; then echo '{"loggedIn":true}'; else touch "$0.asked"; sleep 1; echo '{"loggedIn":false}'; fi
fi`)
  const h = startHelper(null, {}, env)
  while (!existsSync(`${claude}.asked`)) await Bun.sleep(20)
  h.write({ type: "check", provider: "claude" })
  await Bun.sleep(1500)
  const claudes = h.of("hello").map(m => m.providers.find((p: any) => p.id === "claude"))
  expect(claudes.length).toBeGreaterThan(0)
  expect(claudes.every(p => p.signedIn)).toBe(true)
})
