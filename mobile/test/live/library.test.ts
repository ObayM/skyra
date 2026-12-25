import { afterAll, afterEach, expect, test } from "bun:test"
import type { Key } from "../../src/live/key"
import { cleanUp, openHome, records, until } from "./home"
import { quiet, roles } from "./pair"

const { startFakeApi } = require("../../../helper/test/fakes/openai.ts")
const { algebra, startFakeLibrary, slopeSource } = require("../../../helper/test/fakes/courses.ts")
const api = startFakeApi()
const fakes: { stop(): void }[] = [api]
afterEach(cleanUp)
afterAll(() => fakes.forEach(fake => fake.stop()))

function libraryAt(options?: object) {
  const fake = startFakeLibrary(options)
  fakes.push(fake)
  return fake
}

const key: Key = { preset: "custom", baseUrl: api.url, key: "sk-good", model: "fake-1", name: "Fake One" }
const system = () => api.requests.at(-1).messages[0].content as string

test("adds a course without signing in, and teaches its lesson with the computer off", async () => {
  const home = await openHome({ speed: 40 })
  const phone = await home.phone({ key, courses: libraryAt().origin })
  const { library, live, store } = phone
  expect(library.courses.saved()).toBeNull()
  const [course] = await library.courses.list()
  expect(library.courses.saved()).toEqual([algebra])
  const added = library.add(course!)
  expect(library.add(course!)).toBe(added)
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

test("a free chat in a course subject knows the whole course", async () => {
  const home = await openHome({ speed: 40 })
  const phone = await home.phone({ key, courses: libraryAt().origin })
  await until("the computer to be away", () => phone.link.state.phase === "away")
  const chat = phone.live.start({ subject: phone.library.add(algebra) })
  chat.send("Where do I start?")
  await quiet(chat)
  expect(system()).toContain("- lin-2: Two-step equations")
}, 40_000)

test("an added course picks up lessons that came later", async () => {
  const home = await openHome({ speed: 40 })
  const { library, store } = await home.phone({ courses: libraryAt().origin })
  const added = library.add({ ...algebra, lessons: algebra.lessons.slice(0, 1) })
  const lessons = () => store.subjects().find(({ id }) => id === added)!.lessons as object[]
  expect(lessons()).toHaveLength(1)
  await library.refresh("c-alg")
  expect(lessons()).toHaveLength(3)
}, 40_000)

test("courses that cannot load say why", async () => {
  const home = await openHome({ speed: 40 })
  const offline = await home.phone()
  await expect(offline.library.courses.list()).rejects.toMatchObject({ problem: "offline" })
  const broken = await home.phone({ courses: libraryAt({ broken: true }).origin })
  await expect(broken.library.courses.list()).rejects.toMatchObject({ problem: "unknown" })
}, 40_000)
