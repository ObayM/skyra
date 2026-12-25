import { afterEach, expect, test } from "bun:test"
import { workedStep } from "../../../app/answers.mjs"
import { cleanUp, openHome, records, until } from "./home"
import { beside, lastOf, quiet, roles } from "./pair"

afterEach(cleanUp)

const example = {
  kind: "worked",
  prompt: "Solve $2x + 3 = 11$.",
  skill: "Linear equations",
  hints: [],
  text: "So $x = 4$.",
  steps: [{ tex: "2x + 3 = 11", why: "What we have." }, { tex: "2x = 8", why: "Take $3$ from both sides." }, { tex: "x = 4", why: "Halve both sides." }],
}
const wrong = [{ tex: "2x = 14", why: "Adding moves it further away." }, { tex: "2x = 8" }]
const blanks = { ...example, steps: example.steps.map((step, at) => (at === 1 ? { ...step, options: wrong, correct: 1 } : at === 2 ? { ...step, options: [{ tex: "x = 4" }, { tex: "x = 16" }], correct: 0 } : step)) }
const quiz = { kind: "quiz", skill: "Inverse operations", prompt: "What undoes $+3$?", options: [{ text: "Taking 3" }, { text: "Adding 3" }], correct: 0, hints: [] }

async function synced(pose: object) {
  const home = await openHome({ speed: 40 })
  const at = "2026-12-25T10:00:00.000Z"
  await home.post({
    since: 0,
    changes: [
      { kind: "chat", id: "c1", at: Date.now(), data: { title: "Equations", language: "en", created: at, updated: new Date().toISOString() } },
      { kind: "message", id: "m1", at: Date.now(), data: { chat: "c1", message: { role: "learner", text: "Teach me", pos: 1 } } },
      { kind: "message", id: "m2", at: Date.now(), data: { chat: "c1", message: { role: "exercise", pose, progress: {}, pos: 2 } } },
    ],
  })
  home.wake()
  const phone = await home.phone()
  await until("the computer", () => phone.link.state.phase === "ready")
  const chat = phone.live.open("c1")
  const both = beside(phone, chat)
  both.desktop.chat.send("Teach me")
  both.desktop.hear({ type: "exercise", ...pose })
  both.desktop.hear({ type: "done" })
  both.desktop.said.splice(0)
  const card = () => both.desktop.exercise(1)
  const progress = () => chat.view().messages[1].progress as any
  const pick = (choice: number) => {
    const value = workedStep((pose as any).exercise, card().draft, choice)
    chat.draftAnswer("m2", value)
    card().place(value)
    expect(progress()).toEqual(card().progress)
  }
  const same = () => {
    expect(progress()).toEqual(card().progress)
    expect(phone.said().map(withoutHandoff)).toEqual(both.desktop.said.map(withoutHandoff))
    expect(phone.store.stars()).toEqual([])
  }
  return { home, phone, chat, both, card, progress, pick, same }
}

const withoutHandoff = (text: string) => text.replace(/^<handoff>[\s\S]*<\/handoff>\n\n/, "")

test("an example is read line by line and ends without a star", async () => {
  const { phone, chat, card, progress, pick, same } = await synced({ exercise: example })
  pick(0)
  pick(0)
  expect(progress()).toEqual({ draft: [[0], [0], [0]] })
  chat.answer("m2", progress().draft)
  card().nextStep()
  await quiet(chat)
  same()
  expect(progress().outcome).toBe("read")
  expect(withoutHandoff(phone.said()[0]!)).toBe('<exercise_result>{"skill":"Linear equations","result":"read","worked":"example"}</exercise_result>')
}, 20_000)

test("a solution with blanks ends itself and tells the agent what was picked", async () => {
  const { phone, chat, progress, pick, same } = await synced({ exercise: blanks })
  pick(0)
  expect(progress().outcome).toBeUndefined()
  pick(1)
  pick(0)
  await quiet(chat)
  same()
  expect(progress().outcome).toBe("with_misses")
  expect(withoutHandoff(phone.said()[0]!)).toMatch(/^<exercise_result>\{"skill":"Linear equations","result":"with_misses","answers":\["line 2: .+; line 3: .+"\],"hints_seen":0,"worked":"blanks"\}<\/exercise_result>$/)
}, 20_000)

test("blanks filled without a miss are right, still with no star", async () => {
  const { phone, chat, progress, pick, same } = await synced({ exercise: blanks })
  pick(1)
  pick(0)
  await quiet(chat)
  same()
  expect(progress()).toMatchObject({ outcome: "right", star: false })
  expect(phone.said()[0]).toContain('"result":"right"')
  expect(phone.said()[0]).not.toContain("new_star")
}, 20_000)

test("a quick check lights no star and says it was one", async () => {
  const { phone, chat, card, same } = await synced({ exercise: quiz, probe: true })
  chat.answer("m2", "Taking 3")
  card().answer("Taking 3")
  await quiet(chat)
  same()
  expect(withoutHandoff(phone.said()[0]!)).toBe('<exercise_result>{"skill":"Inverse operations","result":"right","answers":["Taking 3"],"hints_seen":0,"probe":true}</exercise_result>')
}, 20_000)

test("it didn't click leaves the card open and shows only the button's words", async () => {
  const { home, phone, chat, both, progress, same } = await synced({ exercise: example })
  chat.didntClick("m2", "It didn't click")
  chat.didntClick("m2", "It didn't click")
  both.desktop.chat.say("It didn't click", `<didnt_click>${example.prompt}</didnt_click>`)
  await quiet(chat)
  same()
  expect(phone.said().map(withoutHandoff)).toEqual(["<didnt_click>Solve $2x + 3 = 11$.</didnt_click>\n\nIt didn't click"])
  expect(progress()).toEqual({})
  expect(roles(chat).filter(role => role === "learner")).toHaveLength(2)
  expect(lastOf(chat, "learner").text).toBe("It didn't click")
  expect(chat.view().after[lastOf(chat, "learner").id]).toBe("m2")
  chat.flush()
  await phone.sync.now()
  expect((await records(home)).messagesOf("c1").filter(({ role }) => role === "learner").map(({ text }) => text)).toEqual(["Teach me", "It didn't click"])
}, 20_000)

test("trying again after a failed reply still says which card didn't click", async () => {
  const { phone, chat } = await synced({ exercise: example })
  chat.didntClick("m2", "It didn't click")
  await until("the message to arrive", () => chat.view().sent)
  phone.reach(false)
  phone.link.background()
  chat.hear(1e6, { type: "error", kind: "offline", resetsAt: "" })
  chat.hear(1e6 + 1, { type: "done", session: null } as never)
  expect(chat.failed()).toBe(true)
  phone.reach(true)
  phone.link.foreground()
  await until("the computer", () => phone.link.state.phase === "ready")
  chat.retry()
  await until("the message again", () => phone.said().length === 2)
  expect(phone.said()[1]).toContain("<didnt_click>Solve $2x + 3 = 11$.</didnt_click>\n\nIt didn't click")
}, 20_000)
