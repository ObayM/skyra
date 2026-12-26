import { afterAll, afterEach, expect, test } from "bun:test"
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { boundFrom, Courses, followingIn, outline } from "../src/courses.ts"
import { shelfAt } from "../src/courseshelf.ts"
import { courseContext } from "../src/teacher.ts"
import { algebra, slopeSource, startFakeLibrary } from "./fakes/courses.ts"
import { collector, removeTempDirs, tempDir } from "./fakes/kit.ts"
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

function fake(options?: Parameters<typeof startFakeLibrary>[0]) {
  const server = startFakeLibrary(options)
  fakes.push(server)
  return server
}

const lesson = (key: string, title: string) => ({ kind: "lesson" as const, key, course: "c-alg", title, courseTitle: "Algebra basics", subject: "math" })

test("the course list is asked for once, kept on disk, and still there offline", async () => {
  const server = fake()
  const file = join(tempDir("skyra-courses-"), "data", "courses.json")
  const courses = new Courses(server.origin, shelfAt(file))
  expect(courses.saved()).toBeNull()
  await courses.list()
  expect(await courses.list()).toEqual([algebra])
  expect(server.asked).toEqual(["courses"])
  expect(JSON.parse(readFileSync(file, "utf8"))).toEqual([algebra])

  const offline = new Courses("http://127.0.0.1:9", shelfAt(file))
  expect(offline.saved()).toEqual([algebra])
  expect((await offline.list().catch(error => error)).problem).toBe("offline")
  expect((await offline.course(lesson("slope-1", "Slope")))?.name).toBe("Algebra basics")
})

test("a list that can't be read says so and never replaces the saved one", async () => {
  const file = join(tempDir("skyra-courses-"), "courses.json")
  const courses = new Courses(fake({ broken: true }).origin, shelfAt(file))
  expect((await courses.list().catch(error => error)).problem).toBe("unknown")
  expect(existsSync(file)).toBe(false)
  writeFileSync(file, "not json")
  expect(new Courses("http://127.0.0.1:9", shelfAt(file)).saved()).toBeNull()
})

test("a lesson is read whole or by slides, once each, and a missing one says so", async () => {
  const server = fake()
  const courses = new Courses(server.origin, { read: () => null, write: () => {} })
  expect(await courses.lesson("slope-1")).toContain(slopeSource)
  await courses.lesson("slope-1")
  await courses.lesson("slope-1", "2-3")
  expect(server.asked).toEqual(["lessons/slope-1", "lessons/slope-1?slides=2-3"])
  expect((await courses.lesson("nope").catch(error => error)).message).toBe('No published lesson with key "nope"')
})

test("what comes next follows the course's order, across chapters", () => {
  expect(followingIn(algebra, lesson("lin-2", "Two-step equations"))).toEqual(lesson("slope-1", "Slope"))
  expect(followingIn(algebra, lesson("slope-1", "Slope"))).toBeNull()
  expect(followingIn(algebra, lesson("gone", "Gone"))).toBeNull()
  expect(followingIn(algebra, { kind: "unit", course: "c-alg", unit: "Linear equations", title: "Linear equations" })).toMatchObject({ kind: "unit", unit: "Graphs" })
  expect(followingIn(algebra, { kind: "unit", course: "c-alg", unit: "Gone", title: "Gone" })).toBeNull()
  expect(followingIn(algebra, { kind: "course", course: "c-alg", title: "Algebra basics" })).toBeNull()
  expect(followingIn(algebra, { ...lesson("lin-1", "Balancing an equation"), done: ["lin-2"] })?.key).toBe("slope-1")
  expect(followingIn(null, lesson("lin-2", "Two-step equations"))).toBeNull()
})

test("the outline lists every lesson with its key under its chapter", () => {
  expect(outline(algebra)).toBe("Linear equations\n- lin-1: Balancing an equation. Do the same to both sides.\n- lin-2: Two-step equations\n\nGraphs\n- slope-1: Slope. How steep a line is.")
})

test("bindings are read defensively", () => {
  expect(boundFrom(JSON.stringify({ kind: "lesson", key: "k", title: "T" }))).toEqual({ kind: "lesson", key: "k", title: "T" })
  expect(boundFrom({ kind: "unit", course: "c", title: "T" })).toBeNull()
  expect(boundFrom("not json")).toBeNull()
  expect(boundFrom("")).toBeNull()
})

test("the prompt keeps the course's order, says material not script, and says when to step in", () => {
  const known = courseContext(lesson("slope-1", "Slope"), "the lesson", outline(algebra), null)
  expect(known).toContain('the lesson "Slope" of the course "Algebra basics"')
  expect(known).toContain("never a script")
  expect(known).toContain("missing the same idea twice")
  expect(known).toContain("Being slow is not stuck")
  expect(known).toContain("- lin-1: Balancing an equation")
  expect(courseContext(lesson("slope-1", "Slope"), null, null, null)).toContain("could not load the lesson")
  expect(courseContext({ kind: "course", course: "c-alg", title: "Algebra basics" }, null, outline(algebra), null)).not.toContain("could not load")
})

function startHelper(server: ReturnType<typeof fake>, skyra = join(tempDir("skyra-courses-data-"), "skyra")) {
  mkdirSync(skyra, { recursive: true })
  writeFileSync(join(skyra, "api.json"), JSON.stringify({ preset: "custom", baseUrl: api.url, key: "sk-good" }))
  const proc = Bun.spawn([process.execPath, join(import.meta.dir, "../src/main.ts")], {
    stdin: "pipe",
    stdout: "pipe",
    stderr: "pipe",
    env: { PATH: "/usr/bin:/bin", HOME: tempDir("skyra-courses-home-"), XDG_DATA_HOME: dirname(skyra), SKYRA_COURSES: server.origin, ...(process.env.LIMN ? { LIMN: process.env.LIMN } : {}) },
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

test("through main.ts: a lesson's chat gets the lesson, its kit and the course, can read an older one, and offers the next", async () => {
  const h = startHelper(fake())
  h.write(opening({ bound: JSON.stringify(lesson("lin-2", "Two-step equations")) }))
  await h.waitFor(m => m.chat === "c1" && m.type === "ready")
  const from = api.requests.length
  const done = h.since(m => m.type === "done")
  const plan = { title: "Two-step equations", concepts: ["Undo addition", "Undo multiplication", "Check the answer"] }
  h.write({
    type: "send",
    chat: "c1",
    text: `replies ${JSON.stringify([{ calls: [{ name: "read_lesson", args: { key: "lin-1" } }] }, { calls: [{ name: "plan_lesson", args: plan }, { name: "next_lesson", args: { title: "Steepness", following: true } }] }, { say: ["never"] }])}`,
  })
  await done
  const [first, second] = api.requests.slice(from)
  const prompt = first.messages[0].content
  expect(prompt).toContain("# Two-step equations")
  expect(prompt).toContain("Second way: Climb the stairs.")
  expect(prompt).toContain("- slope-1: Slope. How steep a line is.")
  expect(prompt).toContain(`The course's next lesson is "Slope"`)
  expect(first.tools.map((t: any) => t.function.name)).toContain("read_lesson")
  expect(second.messages.find((m: any) => m.role === "tool").content).toContain("# Balancing an equation")
  expect(h.events.find(m => m.type === "next")).toEqual({ type: "next", chat: "c1", title: "Slope", mathly: lesson("slope-1", "Slope") })
})

test("through main.ts: a chat outside a course never hears of courses", async () => {
  const server = fake()
  const h = startHelper(server)
  h.write(opening({}))
  await h.waitFor(m => m.chat === "c1" && m.type === "ready")
  const from = api.requests.length
  const done = h.since(m => m.type === "done")
  h.write({ type: "send", chat: "c1", text: "stream" })
  await done
  const [first] = api.requests.slice(from)
  expect(first.messages[0].content).not.toContain("course_start")
  expect(first.tools.map((t: any) => t.function.name)).not.toContain("read_lesson")
  expect(server.asked).toEqual([])
})

test("through main.ts: the list comes from the site, then at once from disk even when the site is down", async () => {
  const server = fake()
  const h = startHelper(server)
  h.write({ type: "courses" })
  expect((await h.waitFor(m => m.type === "courses")).courses).toEqual([algebra])
  const down = fake({ broken: true })
  const later = startHelper(down, h.skyra)
  later.write({ type: "courses" })
  expect((await later.waitFor(m => m.type === "courses")).courses).toEqual([algebra])
  const fresh = startHelper(down)
  fresh.write({ type: "courses" })
  expect((await fresh.waitFor(m => m.type === "courses")).problem).toBe("unknown")
})

test("a lesson read before is still there when the site goes away, and a full disk doesn't hide the list", async () => {
  const server = fake()
  const courses = new Courses(server.origin, { read: () => null, write: () => { throw new Error("no space left") } })
  expect(await courses.list()).toEqual([algebra])
  const read = await courses.lesson("slope-1")
  server.stop()
  const now = Date.now
  Date.now = () => now() + 3_600_000
  try {
    expect(await courses.lesson("slope-1")).toBe(read)
    expect((await courses.course(lesson("slope-1", "Slope")))?.name).toBe("Algebra basics")
  } finally {
    Date.now = now
  }
})
