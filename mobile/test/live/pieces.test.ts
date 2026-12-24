import { afterEach, expect, test } from "bun:test"
import { createHash } from "node:crypto"
import { mkdirSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import type { AgentState, Agents } from "../../../helper/src/wire.ts"
import { sha1 } from "../../src/data/sha1"
import { modelName, startingChoice } from "../../src/live/agents"
import { givenOf } from "../../src/live/exercise"
import { cleanUp, openHome, until } from "./home"
import { quiet, roles } from "./pair"

afterEach(cleanUp)

test("the star's id is the hash the desktop makes", () => {
  for (const text of ["", "abc", "c1\nقانون كبلر الثالث", "x".repeat(55), "x".repeat(56), "x".repeat(64), "ع".repeat(400)]) {
    expect(sha1(text)).toBe(createHash("sha1").update(text).digest("hex"))
  }
})

test("the page's values become the answers the desktop saves", () => {
  expect(givenOf({ kind: "quiz", options: [{ text: "A" }, { text: "B" }] }, 1)).toBe("B")
  expect(givenOf({ kind: "numeric" }, " 8 ")).toBe("8")
  expect(givenOf({ kind: "match", pairs: [{ left: "a", right: "1" }, { left: "b", right: "2" }], decoys: ["3"] }, ["3", null])).toEqual([2, null])
  expect(givenOf({ kind: "order" }, [1, 0])).toEqual([1, 0])
})

test("a new lesson starts with an agent that is ready", () => {
  const state = (status: AgentState["status"], models: string[] = []): AgentState => ({ status, version: null, models: models.map(id => ({ id, name: id.toUpperCase(), efforts: ["medium", "high"], defaultEffort: null })) })
  const agents: Agents = { claude: state("missing"), codex: state("ready", ["luna"]), agy: state("signed_out"), api: state("missing") }
  expect(startingChoice(agents)).toEqual({ provider: "codex", model: "luna", effort: "medium" })
  expect(startingChoice(null)).toEqual({ provider: "claude", model: "sonnet", effort: "low" })
  expect(modelName(agents, { provider: "codex", model: "luna", effort: "" })).toBe("LUNA")
  expect(modelName(agents, { provider: "agy", model: "", effort: "" })).toBe("Gemini")
})

test("a lesson of a split subject opens once, and its next lesson is the one after it", async () => {
  const home = await openHome({ speed: 40 })
  home.wake()
  const lessons = ["Orbits", "Tides", "Comets"].map((title, at) => ({ id: `p${at}`, title, file: "book.pdf", from: at * 10 + 1, to: at * 10 + 10 }))
  await home.post({ since: 0, changes: [{ kind: "subject", id: "s1", at: Date.now() + 5, data: { name: "Physics", created: "2026-12-01", lessons } }] })
  const phone = await home.phone()
  const chat = phone.live.startLesson("s1", "p1")!
  expect(chat.view()).toMatchObject({ title: "Tides", subject: "s1", language: "en", busy: true })
  expect(chat.view().messages[0].text).toBe('<lesson_start>The learner pressed Start on "Tides". It is in book.pdf, pages 11 to 20. The lesson before it is "Orbits". The lesson after it is "Comets".</lesson_start>')
  await quiet(chat)
  expect(roles(chat)).toEqual(["result", "agent", "plan", "agent"])
  expect(phone.live.startLesson("s1", "p1")).toBe(chat)
  expect(phone.live.startLesson("s1", "gone")).toBeNull()
}, 20_000)

test("a Mathly lesson tells the agent which lesson was picked", async () => {
  const home = await openHome({ speed: 40 })
  home.wake()
  const mathly = { course: "c-alg", title: "Algebra", subject: "math" }
  await home.post({ since: 0, changes: [{ kind: "subject", id: "s1", at: Date.now() + 5, data: { name: "Algebra", created: "2026-12-01", mathly, lessons: [{ id: "slope-1", title: "Slope of a line" }] } }] })
  const phone = await home.phone()
  const chat = phone.live.startLesson("s1", "slope-1")!
  expect(chat.view().messages[0].text).toBe('<mathly_start>The learner picked the lesson "Slope of a line" from the course "Algebra" on Mathly to learn now.</mathly_start>')
  await quiet(chat)
  expect(chat.view().messages.at(-1)).toMatchObject({ role: "error", kind: "mathly_out" })
  writeFileSync(join(home.dir, "mathly.json"), "{}")
  await Bun.sleep(200)
  chat.retry()
  await quiet(chat)
  expect(roles(chat).at(-1)).toBe("exercise")
}, 20_000)

test("the computer teaches a course that was just added on the phone", async () => {
  const home = await openHome({ speed: 40 })
  home.wake()
  writeFileSync(join(home.dir, "mathly.json"), "{}")
  const phone = await home.phone()
  const added = phone.store.addSubject({ name: "Algebra", mathly: { course: "c-alg", title: "Algebra", subject: "math" }, lessons: [{ id: "slope-1", title: "Slope of a line" }] })
  const chat = phone.live.startLesson(added, "slope-1")!
  await quiet(chat)
  expect(roles(chat).at(-1)).toBe("exercise")
}, 20_000)

test("a scene's picture comes from the computer", async () => {
  const home = await openHome({ speed: 40 })
  home.wake()
  mkdirSync(join(home.dir, "figures"))
  writeFileSync(join(home.dir, "figures", "heart.png"), "png")
  const phone = await home.phone()
  const asked = phone.live.picture("/figures/heart.png")
  expect(await asked).toBe(`data:image/png;base64,${btoa("png")}`)
  expect(await phone.live.picture("/figures/none.png")).toBeNull()
  await until("ready", () => phone.link.state.phase === "ready")
}, 20_000)
