import { expect, test } from "bun:test"
import { behindOf, caughtUp, handoff, movedOn, seenOf, sessionsOf } from "../../app/handoff.mjs"

const quiz = JSON.stringify({ exercise: { kind: "quiz", prompt: "Which law ties a year to a distance?", options: [{ text: "Newton's first" }, { text: "Kepler's third" }], correct: 1, skill: "Kepler's third law" } })
const numeric = JSON.stringify({ exercise: { kind: "numeric", prompt: "How long is a year at 4 AU?", answers: [8], unit: "years", skill: "Kepler's third law" } })
const result = `<exercise_result>${JSON.stringify({ skill: "Kepler's third law", result: "right", answers: ["Kepler's third"], hints_seen: 0, new_star: true })}</exercise_result>`

const chat = [
  { role: "learner", text: "Why is a far planet's year longer?" },
  { role: "agent", text: "Guess first: twice as far, twice as long?" },
  { role: "scene", scene: "{}", title: "Distance and year" },
  { role: "exercise", pose: quiz, progress: JSON.stringify({ tries: ["Kepler's third"], outcome: "right" }) },
  { role: "result", text: result },
  { role: "check", text: "", lines: 3 },
  { role: "pad", wrong: 2 },
  { role: "exercise", pose: numeric, progress: "{}" },
  { role: "switch", text: "Gemini 4 Neon" },
]
const plan = { title: "Kepler's laws", concepts: [{ name: "First law", earned: true }, { name: "Second law", dropped: true }, { name: "Third law" }] }

test("a provider's first time in a chat gets the whole chat as written", () => {
  const note = handoff(chat, undefined, plan)
  expect(note.startsWith("<handoff>\nThe learner switched this chat to you from another agent.")).toBe(true)
  expect(note.endsWith("</handoff>")).toBe(true)
  expect(note).toContain("Learner: Why is a far planet's year longer?")
  expect(note).toContain("Skyra: Guess first: twice as far, twice as long?")
  expect(note).toContain("[Scene: Distance and year]")
  expect(note).toContain("[Exercise: Which law ties a year to a distance? Choices: Newton's first | Kepler's third. Answer: Kepler's third.]")
  expect(note).toContain(`[exercise_result: {"skill":"Kepler's third law","result":"right"`)
  expect(note).toContain("[Check my work, 3 handwritten lines on the pad]")
  expect(note).toContain("[Pad: the first wrong step is line 2]")
  expect(note).toContain("[Exercise: How long is a year at 4 AU? Answer: 8 years. Not answered yet.]")
  expect(note).toContain("[Switched to Gemini 4 Neon]")
  expect(note).toContain(`Lesson plan "Kepler's laws". Earned: First law. Still to learn: Third law.`)
  expect(note).not.toContain("left out")
})

test("a long chat keeps the newest messages and says how many were left out", () => {
  const long = [...Array.from({ length: 30 }, (_, i) => ({ role: i % 2 ? "agent" : "learner", text: `${i} `.padEnd(2000, "x") })), { role: "switch", text: "GPT-6-Luna" }]
  const note = handoff(long, undefined, null)
  expect(note.length).toBeLessThan(41_000)
  expect(note).toContain("(11 earlier messages left out)")
  expect(note).not.toContain("Learner: 10 ")
  expect(note).toContain("Skyra: 11 ")
  expect(note).toContain("Skyra: 29 ")
  expect(note).toContain("[Switched to GPT-6-Luna]")
  expect(handoff(long, undefined, null, 100)).toContain("(30 earlier messages left out)")
})

test("switching back gets only what happened since that provider last saw the chat", () => {
  const back = [...chat, { role: "learner", text: "And the moon?" }, { role: "agent", text: "About 27 days." }, { role: "switch", text: "Haiku 5.5" }]
  const note = handoff(back, chat.length - 1, null)
  expect(note.startsWith("<handoff>\nThe learner switched this chat back to you. This is what happened since you last saw it.")).toBe(true)
  expect(note).toContain("[Switched to Gemini 4 Neon]\n\nLearner: And the moon?\n\nSkyra: About 27 days.\n\n[Switched to Haiku 5.5]")
  expect(note).not.toContain("far planet")
})

test("what another device added is handed over, what this one wrote isn't", () => {
  const messages = ["Why?", "Because.", "And the moon?", "27 days."].map((text, at) => ({ id: `m${at}`, role: at % 2 ? "agent" : "learner", text }))
  const behind = behindOf(messages, ["m0", "m1"], { claude: 2, agy: 1 }, {})
  expect(behind).toEqual({ claude: 2, agy: 1 })
  const note = handoff(movedOn(messages, behind.claude), behind.claude, null)
  expect(note).toContain("[Switched to another device]\n\nLearner: And the moon?\n\nSkyra: 27 days.")
  expect(note).not.toContain("Why?")
  expect(behindOf(messages, messages.map(({ id }) => id), { claude: 4 }, {})).toEqual({})
  expect(behindOf(messages, [], { claude: 4 }, {})).toEqual({})
})

test("no handoff without a switch since the provider last saw the chat", () => {
  expect(handoff([], undefined, plan)).toBe("")
  expect(handoff(chat.slice(0, 3), 3, plan)).toBe("")
  expect(handoff([...chat, { role: "learner", text: "more" }], chat.length, null)).toBe("")
  expect(handoff([...chat, { role: "added", text: "a.pdf\nb.pdf" }], chat.length, null)).toBe("")
})

test("each provider resumes its own session, old chat files included", () => {
  expect(sessionsOf({ provider: "claude", session: "c-1" })).toEqual({ claude: "c-1" })
  expect(sessionsOf({ session: "c-1" })).toEqual({ claude: "c-1" })
  expect(sessionsOf({ provider: "agy", session: "", sessions: { claude: "c-1" } })).toEqual({ claude: "c-1" })
  expect(sessionsOf({ provider: "agy", session: "s-2", sessions: { claude: "c-1", agy: "s-1" } })).toEqual({ claude: "c-1", agy: "s-2" })
  expect(sessionsOf({ provider: "codex", sessions: { claude: "c-1", agy: "s-1" } }).codex).toBeUndefined()
})

test("an old chat counts as fully seen by its one provider", () => {
  expect(seenOf({ provider: "codex", messages: [{}, {}, {}] })).toEqual({ codex: 3 })
  expect(seenOf({ messages: [{}] })).toEqual({ claude: 1 })
  expect(seenOf({ provider: "agy", seen: { claude: 4, agy: 6 }, messages: [] })).toEqual({ claude: 4, agy: 6 })
})

test("a placing exercise hands over its answer in words", () => {
  const match = JSON.stringify({ exercise: { kind: "match", prompt: "Match each drug.", pairs: [{ left: "Metoprolol", right: "Beta blocker" }, { left: "Lisinopril", right: "ACE inhibitor" }], skill: "Drug classes" } })
  const hotspot = JSON.stringify({ exercise: { kind: "hotspot", prompt: "Tap the foramen ovale.", target: { kind: "circle", x: 6.2, y: 8.4, r: 0.8 }, skill: "Fetal shunts" } })
  const note = handoff([{ role: "exercise", pose: match, progress: "{}" }, { role: "exercise", pose: hotspot, progress: "{}" }], undefined, null)
  expect(note).toContain("[Exercise: Match each drug. Answer: Metoprolol → Beta blocker; Lisinopril → ACE inhibitor. Not answered yet.]")
  expect(note).toContain("[Exercise: Tap the foramen ovale. Answer: tapped (6.2, 8.4). Not answered yet.]")
})

test("a worked example has no answer key, its blanks do, and a quick check says it is one", () => {
  const steps = [{ tex: "2x + 3 = 11" }, { tex: "2x = \\textcolor{primary}{8}" }, { tex: "x = 4" }]
  const worked = { kind: "worked", prompt: "Solve $2x + 3 = 11$.", skill: "Linear equations", hints: [], steps }
  const blank = { ...worked, steps: steps.map((step, i) => (i === 1 ? { ...step, options: [{ tex: "2x = 8" }, { tex: "2x = 14", why: "Adding." }], correct: 0 } : step)) }
  const line = (pose: object, progress = {}) => handoff([{ role: "exercise", pose: JSON.stringify(pose), progress: JSON.stringify(progress) }], undefined, null)
  expect(line({ exercise: worked })).toContain("[Worked example to read: Solve $2x + 3 = 11$. Lines: $2x + 3 = 11$; $2x = \\textcolor{primary}{8}$; $x = 4$. Not read to the end yet.]")
  expect(line({ exercise: worked }, { outcome: "read" })).toContain("$x = 4$.]")
  expect(line({ exercise: blank }, { outcome: "with_misses" })).toContain("[Worked solution with blanks: Solve $2x + 3 = 11$. Answer: line 2: $2x = 8$.]")
  expect(line({ ...JSON.parse(quiz), probe: true })).toContain("[Quick check: Which law ties a year to a distance?")
})

test("an agent that has replied is no longer behind", () => {
  expect(caughtUp({ claude: 3, codex: 5 }, "claude")).toEqual({ codex: 5 })
  expect(caughtUp({}, "claude")).toEqual({})
})
