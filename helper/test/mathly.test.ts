import { afterAll, afterEach, expect, test } from "bun:test"
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { boundFrom, slidesFrom } from "../src/mathly.ts"
import { DeskMathly } from "../src/mathlydesk.ts"
import { mathlyContext } from "../src/teacher.ts"
import { collector, removeTempDirs, tempDir } from "./fakes/kit.ts"
import { slopeSource, startFakeMathly } from "./fakes/mathly.ts"
import { startFakeApi } from "./fakes/openai.ts"

const fakes: { stop(): void }[] = []
const helpers: ReturnType<typeof Bun.spawn>[] = []
const api = startFakeApi()
afterEach(async () => {
  fakes.splice(0).forEach(f => f.stop())
  for (const proc of helpers.splice(0)) {
    ;(proc.stdin as any).end()
    await proc.exited
  }
})
afterAll(() => {
  api.stop()
  removeTempDirs()
})

function fake(options?: Parameters<typeof startFakeMathly>[0]) {
  const server = startFakeMathly(options)
  fakes.push(server)
  return server
}

const browser = (url: string) => fetch(url).then(response => response.text()).catch(() => "")

function signedIn(server: ReturnType<typeof fake>) {
  const file = join(tempDir("skyra-mathly-"), "mathly.json")
  writeFileSync(file, JSON.stringify(server.grant()), { mode: 0o600 })
  return new DeskMathly(file, server.origin)
}

test("signs in with dynamic registration and PKCE, and keeps the tokens in a file only the learner can read", async () => {
  const server = fake()
  const file = join(tempDir("skyra-mathly-"), "data", "mathly.json")
  const mathly = new DeskMathly(file, server.origin)
  let shown = ""
  await mathly.signIn(url => void browser(url).then(page => (shown = page)), "You can close this tab.")
  expect(mathly.signedIn()).toBe(true)
  expect(statSync(file).mode & 0o777).toBe(0o600)
  const saved = JSON.parse(readFileSync(file, "utf8"))
  expect(saved.access).toMatch(/^at-/)
  expect(saved.refresh).toMatch(/^rt-/)
  expect([...server.clients.values()][0]![0]).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/callback$/)
  const [exchange] = server.tokenRequests
  expect(exchange).toMatchObject({ grant_type: "authorization_code", resource: `${server.origin}/api/mcp` })
  expect(exchange!.code_verifier!.length).toBeGreaterThan(40)
  await Bun.sleep(20)
  expect(shown).toContain("You can close this tab.")
  expect((await mathly.call("browse_catalog", {})).text).toContain("Algebra basics")
})

test("a sign in the learner turns down says denied and saves nothing", async () => {
  const server = fake({ deny: true })
  const mathly = new DeskMathly(join(tempDir("skyra-mathly-"), "mathly.json"), server.origin)
  const failed = await mathly.signIn(url => void browser(url), "").catch(error => error)
  expect(failed.problem).toBe("denied")
  expect(mathly.signedIn()).toBe(false)
})

test("signing out stops a sign in that is waiting on the browser", async () => {
  const server = fake()
  const mathly = new DeskMathly(join(tempDir("skyra-mathly-"), "mathly.json"), server.origin)
  const opened = Promise.withResolvers<string>()
  const waiting = mathly.signIn(url => opened.resolve(url), "").catch(error => error)
  await opened.promise
  mathly.signOut()
  expect((await waiting).problem).toBe("signed_out")
  expect(mathly.signedIn()).toBe(false)
})

test("an expired token is refreshed once, even when two calls race, and the new one is saved", async () => {
  const server = fake()
  const mathly = signedIn(server)
  server.expire()
  const [a, b] = await Promise.all([mathly.call("find_lessons", { query: "slope" }), mathly.call("browse_catalog", {})])
  expect(a.text).toContain("slope-1")
  expect(b.text).toContain("c-alg")
  expect(server.tokenRequests.filter(r => r.grant_type === "refresh_token")).toHaveLength(1)
  expect(server.tokenRequests[0]!.resource).toBe(`${server.origin}/api/mcp`)
  expect(JSON.parse(readFileSync(mathly.file, "utf8")).refresh).not.toBe(server.tokenRequests[0]!.refresh_token)
})

test("a token close to running out is refreshed before the call", async () => {
  const server = fake()
  const mathly = signedIn(server)
  writeFileSync(mathly.file, JSON.stringify({ ...JSON.parse(readFileSync(mathly.file, "utf8")), expires: Date.now() + 1000 }))
  await mathly.call("browse_catalog", {})
  expect(server.tokenRequests.map(r => r.grant_type)).toEqual(["refresh_token"])
})

test("a refresh Mathly refuses signs out, and a 403 says the account is not allowed", async () => {
  const server = fake()
  const mathly = signedIn(server)
  server.expire()
  server.forgetRefresh()
  expect((await mathly.call("browse_catalog", {}).catch(error => error)).problem).toBe("signed_out")
  expect(existsSync(mathly.file)).toBe(false)
  const strict = fake({ forbidden: true })
  const refused = signedIn(strict)
  expect((await refused.call("browse_catalog", {}).catch(error => error)).problem).toBe("denied")
  expect(refused.signedIn()).toBe(false)
})

test("Mathly out of reach is offline", async () => {
  const mathly = new DeskMathly(join(tempDir("skyra-mathly-"), "mathly.json"), "http://127.0.0.1:9")
  writeFileSync(mathly.file, JSON.stringify({ origin: "http://127.0.0.1:9", clientId: "c", tokenUrl: "http://127.0.0.1:9/t", access: "a", refresh: "r", expires: Date.now() + 3600_000 }))
  expect((await mathly.call("browse_catalog", {}).catch(error => error)).problem).toBe("offline")
})

test("material: a lesson's source, a unit's lessons, a whole course's units", async () => {
  const mathly = signedIn(fake())
  expect(await mathly.material({ kind: "lesson", key: "slope-1", title: "Slope" })).toContain(slopeSource)
  expect(await mathly.material({ kind: "unit", course: "c-alg", unit: "Linear equations", title: "Linear equations" })).toBe(
    "- lin-1: Balancing an equation. Do the same to both sides.\n- lin-2: Two-step equations",
  )
  expect(await mathly.material({ kind: "course", course: "c-alg", title: "Algebra basics" })).toBe(
    "Linear equations\n- lin-1: Balancing an equation. Do the same to both sides.\n- lin-2: Two-step equations\n\nGraphs\n- slope-1: Slope. How steep a line is.",
  )
})

test("bindings and slide picks are read defensively", () => {
  expect(boundFrom(JSON.stringify({ kind: "lesson", key: "k", title: "T" }))).toEqual({ kind: "lesson", key: "k", title: "T" })
  expect(boundFrom({ kind: "unit", course: "c", title: "T" })).toBeNull()
  expect(boundFrom("not json")).toBeNull()
  expect(boundFrom("")).toBeNull()
  expect(slidesFrom("3-6")).toEqual({ from: 3, to: 6 })
  expect(slidesFrom("rise, try")).toEqual(["rise", "try"])
  expect(slidesFrom("")).toBeUndefined()
})

test("the prompt says reference not script, and plans a unit's first lesson only", () => {
  const unit = mathlyContext({ kind: "unit", course: "c-alg", unit: "Graphs", title: "Graphs", courseTitle: "Algebra basics" }, "- slope-1: Slope")
  expect(unit).toContain('the unit "Graphs" of the Mathly course "Algebra basics"')
  expect(unit).toContain("never your script")
  expect(unit).toContain("plan only its first lesson")
  expect(mathlyContext({ kind: "lesson", key: "slope-1", title: "Slope" }, null)).toContain("could not load it from Mathly")
})

function startHelper(server: ReturnType<typeof fake>, saved?: object) {
  const data = tempDir("skyra-mathly-data-")
  const skyra = join(data, "skyra")
  mkdirSync(skyra, { recursive: true })
  writeFileSync(join(skyra, "api.json"), JSON.stringify({ preset: "custom", baseUrl: api.url, key: "sk-good" }))
  if (saved) writeFileSync(join(skyra, "mathly.json"), JSON.stringify(saved), { mode: 0o600 })
  const proc = Bun.spawn([process.execPath, join(import.meta.dir, "../src/main.ts")], {
    stdin: "pipe",
    stdout: "pipe",
    stderr: "pipe",
    env: { PATH: "/usr/bin:/bin", HOME: tempDir("skyra-mathly-home-"), XDG_DATA_HOME: data, SKYRA_MATHLY: server.origin, ...(process.env.LIMN ? { LIMN: process.env.LIMN } : {}) },
  })
  helpers.push(proc)
  const events = collector()
  const logs: string[] = []
  ;(async () => {
    let buffer = ""
    for await (const chunk of proc.stdout as ReadableStream<Uint8Array>) {
      buffer += new TextDecoder().decode(chunk)
      let newline
      while ((newline = buffer.indexOf("\n")) >= 0) {
        events.emit(JSON.parse(buffer.slice(0, newline)))
        buffer = buffer.slice(newline + 1)
      }
    }
  })()
  ;(async () => {
    for await (const chunk of proc.stderr as ReadableStream<Uint8Array>) logs.push(new TextDecoder().decode(chunk))
  })()
  const write = (message: object) => {
    ;(proc.stdin as any).write(JSON.stringify(message) + "\n")
    ;(proc.stdin as any).flush()
  }
  const since = (test: (m: any) => boolean) => {
    const from = events.events.length
    return events.waitFor(m => events.events.indexOf(m) >= from && test(m))
  }
  return { skyra, logs, write, since, ...events }
}

const opening = (extra: object) => ({ type: "open", chat: "c1", cwd: "/tmp", provider: "api", model: "fake-1", ...extra })
const scene = `scene plane {
  x: [-1, 5]
  y: [-1, 5]
  param m = 1 { range: [-2, 2], step: 0.5 }
  slider m
  curve line = m * x
}`

test("through main.ts: a chat bound to a Mathly unit gets its lessons, the plan tools and the Mathly tools, and shows a Mathly scene as it is", async () => {
  const server = fake()
  const h = startHelper(server, server.grant())
  const bound = JSON.stringify({ kind: "unit", course: "c-alg", unit: "Graphs", title: "Graphs", courseTitle: "Algebra basics", subject: "math" })
  h.write(opening({ mathly: true, bound }))
  await h.waitFor(m => m.chat === "c1" && m.type === "ready")
  const from = api.requests.length
  const done = h.since(m => m.type === "done")
  h.write({
    type: "send",
    chat: "c1",
    text: `replies ${JSON.stringify([{ calls: [{ name: "read_mathly", args: { key: "slope-1" } }] }, { calls: [{ name: "show_scene", args: { teach: "Drag it.", limn: scene } }] }, { say: ["never"] }])}`,
  })
  await done
  const [first, second] = api.requests.slice(from)
  const prompt = first.messages[0].content
  expect(prompt).toContain('The learner chose to learn the unit "Graphs" of the Mathly course "Algebra basics" in this chat.')
  expect(prompt).toContain("- slope-1: Slope. How steep a line is.")
  expect(prompt).toContain("Mathly is a reference, never a script")
  expect(prompt).not.toMatch(/Limn has more than is written out here:[^\n]*\b3d \(/)
  expect(first.tools.map((t: any) => t.function.name)).toEqual(["note_place", "show_scene", "ask_exercise", "work_example", "mark_pad", "mark_photo", "remember", "set_language", "limn_lines", "propose_cards", "plan_lesson", "next_lesson", "find_mathly", "read_mathly"])
  expect(second.messages.find((m: any) => m.role === "tool").content).toContain("```limn\nlesson \"Slope\"")
  expect(h.events.some(m => m.type === "scene" && m.chat === "c1")).toBe(true)
  expect(server.calls.map(c => c.name).sort()).toEqual(["browse_catalog", "browse_catalog", "get_lesson"])
  expect(prompt).not.toContain("Mathly's next")
  expect(h.logs.join("")).not.toMatch(/at-\d|rt-\d/)
})

test("through main.ts: a Mathly lesson chat offers Mathly's next lesson, across units, as the next card", async () => {
  const server = fake()
  const h = startHelper(server, server.grant())
  const bound = JSON.stringify({ kind: "lesson", key: "lin-2", course: "c-alg", title: "Two-step equations", courseTitle: "Algebra basics", subject: "math" })
  h.write(opening({ mathly: true, bound }))
  await h.waitFor(m => m.chat === "c1" && m.type === "ready")
  const from = api.requests.length
  const done = h.since(m => m.type === "done")
  h.write({
    type: "send",
    chat: "c1",
    text: `replies ${JSON.stringify([{ calls: [{ name: "plan_lesson", args: { title: "Two-step equations", concepts: ["Undo addition", "Undo multiplication", "Check the answer"] } }, { name: "next_lesson", args: { title: "Steepness", mathly: true } }] }, { say: ["never"] }])}`,
  })
  await done
  expect(api.requests[from].messages[0].content).toContain(`Mathly's next lesson is "Slope". Offer it by calling next_lesson with mathly: true`)
  expect(h.events.find(m => m.type === "next")).toEqual({ type: "next", chat: "c1", title: "Slope", mathly: { kind: "lesson", key: "slope-1", title: "Slope", course: "c-alg", courseTitle: "Algebra basics", subject: "math" } })
})

test("through main.ts: with Mathly off, a bound chat is a plain chat with no Mathly tools or words", async () => {
  const server = fake()
  const h = startHelper(server, server.grant())
  h.write(opening({ bound: JSON.stringify({ kind: "lesson", key: "slope-1", title: "Slope" }) }))
  await h.waitFor(m => m.chat === "c1" && m.type === "ready")
  const from = api.requests.length
  const done = h.since(m => m.type === "done")
  h.write({ type: "send", chat: "c1", text: "stream" })
  await done
  const [first] = api.requests.slice(from)
  expect(first.messages[0].content).not.toContain("Mathly")
  expect(first.tools.map((t: any) => t.function.name)).toEqual(["note_place", "show_scene", "ask_exercise", "work_example", "mark_pad", "mark_photo", "remember", "set_language", "limn_lines", "propose_cards"])
  expect(server.calls).toEqual([])
})

test("through main.ts: status, sign in through the browser, the catalog, a course, sign out", async () => {
  const server = fake()
  const h = startHelper(server)
  h.write({ type: "mathly", op: "status" })
  expect((await h.waitFor(m => m.type === "mathly")).state).toBe("signed_out")
  const signing = h.since(m => m.type === "mathly" && m.state === "signing_in")
  h.write({ type: "mathly", op: "signin", page: "Done here." })
  const signed = h.since(m => m.type === "mathly" && m.state === "signed_in")
  expect(await browser((await signing).url)).toContain("Done here.")
  await signed
  expect(statSync(join(h.skyra, "mathly.json")).mode & 0o777).toBe(0o600)
  const listed = h.since(m => m.type === "mathly" && m.id === 1)
  h.write({ type: "mathly", op: "catalog", id: 1 })
  expect((await listed).catalog.courses.map((c: any) => c.name)).toEqual(["Algebra basics", "أساسيات الجبر"])
  const course = h.since(m => m.type === "mathly" && m.id === 2)
  h.write({ type: "mathly", op: "catalog", id: 2, course: "c-alg" })
  expect((await course).catalog.units.map((u: any) => u.name)).toEqual(["Linear equations", "Graphs"])
  const out = h.since(m => m.type === "mathly" && m.state === "signed_out")
  h.write({ type: "mathly", op: "signout" })
  await out
  expect(existsSync(join(h.skyra, "mathly.json"))).toBe(false)
  const refused = h.since(m => m.type === "mathly" && m.id === 3)
  h.write({ type: "mathly", op: "catalog", id: 3 })
  expect((await refused).problem).toBe("signed_out")
  expect(h.logs.join("")).not.toMatch(/at-\d|rt-\d|code-\d/)
})
