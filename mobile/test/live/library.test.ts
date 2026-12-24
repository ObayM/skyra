import { afterAll, afterEach, expect, test } from "bun:test"
import type { Key } from "../../src/live/key"
import { cleanUp, openHome, records, until } from "./home"
import { quiet, roles } from "./pair"

const { startFakeApi } = require("../../../helper/test/fakes/openai.ts")
const { startFakeMathly, slopeSource } = require("../../../helper/test/fakes/mathly.ts")
const api = startFakeApi()
const fakes: { stop(): void }[] = [api]
afterEach(cleanUp)
afterAll(() => fakes.forEach(fake => fake.stop()))

function mathlyAt(options?: object) {
  const fake = startFakeMathly(options)
  fakes.push(fake)
  return fake
}

const key: Key = { preset: "custom", baseUrl: api.url, key: "sk-good", model: "fake-1", name: "Fake One" }
const allow = async (url: string) => (await fetch(url, { redirect: "manual" })).headers.get("location")!
const system = () => api.requests.at(-1).messages[0].content as string

test("signs in through the browser, adds a course, and teaches its lesson with the computer off", async () => {
  const fake = mathlyAt()
  const home = await openHome({ speed: 40 })
  const phone = await home.phone({ key, mathly: fake.origin })
  const { library, live, store } = phone
  expect(library.entry()).toEqual({ phase: "out" })
  await library.signIn()
  expect(library.entry()).toEqual({ phase: "waiting" })
  const back = await allow(phone.opens[0]!)
  expect(back).toStartWith("skyra://mathly?")
  await library.cameBack("skyra://review")
  await library.cameBack(back)
  expect(library.entry()).toEqual({ phase: "in" })
  await library.cameBack(back)
  expect(library.entry()).toEqual({ phase: "in" })

  const courses = await library.courses()
  expect(courses.map(({ name, units, lessons }) => [name, units, lessons])).toEqual([["Algebra basics", 2, 3], ["أساسيات الجبر", 1, 1]])
  const added = await library.add(courses[0]!)
  expect(await library.add(courses[0]!)).toBe(added)
  await phone.sync.now()
  const { of } = await records(home)
  expect(of("subject").find(({ id }) => id === added)!.data).toMatchObject({ name: "Algebra basics", mathly: { course: "c-alg", title: "Algebra basics", subject: "math" }, lessons: [{ id: "lin-1", title: "Balancing an equation", unit: "Linear equations", summary: "Do the same to both sides." }, { id: "lin-2" }, { id: "slope-1", unit: "Graphs" }] })

  await until("the computer to be away", () => phone.link.state.phase === "away")
  const chat = live.startLesson(added, "slope-1")!
  await quiet(chat)
  expect(roles(chat)).toContain("agent")
  expect(system()).toContain(slopeSource)
  expect(store.header(chat.id)).toMatchObject({ lesson: "slope-1", mathly: { kind: "lesson", key: "slope-1" } })
}, 40_000)

test("a signed out phone says so in the lesson, and signing in lets it go on", async () => {
  const fake = mathlyAt()
  const home = await openHome({ speed: 40 })
  const vault = new Map<string, string | null>([["mathly", JSON.stringify(fake.grant())]])
  const phone = await home.phone({ key, vault, mathly: fake.origin })
  const { library, live } = phone
  await until("the computer to be away", () => phone.link.state.phase === "away")
  const added = await library.add((await library.courses())[0]!)
  fake.expire()
  fake.forgetRefresh()
  await expect(library.courses()).rejects.toThrow()
  expect(library.entry()).toEqual({ phase: "out" })
  const chat = live.startLesson(added, "lin-1")!
  await quiet(chat)
  expect(chat.view().messages.at(-1)).toMatchObject({ role: "error", kind: "mathly_out" })
  await library.signIn()
  await library.cameBack(await allow(phone.opens[0]!))
  chat.retry()
  await quiet(chat)
  expect(chat.failed()).toBe(false)
  expect(system()).toContain("# Balancing an equation")
}, 40_000)

test("a sign in turned down, or a Mathly out of reach, says why", async () => {
  const home = await openHome({ speed: 40 })
  const denied = await home.phone({ mathly: mathlyAt({ deny: true }).origin })
  await denied.library.signIn()
  await denied.library.cameBack(await allow(denied.opens[0]!))
  expect(denied.library.entry()).toEqual({ phase: "out", problem: "denied" })
  const offline = await home.phone()
  await offline.library.signIn()
  expect(offline.library.entry()).toEqual({ phase: "out", problem: "offline" })
  expect(offline.opens).toEqual([])
}, 40_000)
