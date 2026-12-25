import { afterAll, beforeEach, expect, test } from "bun:test"
import { Mathly } from "../src/mathly.ts"
import { craft, vaultAt } from "../src/mathlydesk.ts"
import { openPocket, type PocketConfig } from "../src/pocket.ts"
import type { Shelf } from "../src/book.ts"
import type { AgentEvent, Open } from "../src/wire.ts"
import { removeTempDirs, tempDir } from "./fakes/kit.ts"
import { slopeSource, startFakeMathly } from "./fakes/mathly.ts"
import { startFakeApi } from "./fakes/openai.ts"

const api = startFakeApi()
const library = startFakeMathly()
const vault = vaultAt(`${tempDir("skyra-pocket-")}/mathly.json`)
afterAll(() => {
  api.stop()
  library.stop()
  removeTempDirs()
})

const scene = 'scene plane {\n  x: [0, 10]\n  y: [0, 10]\n  point p = (2, 3) {}\n}'
const quiz = 'quiz {\n  ask "Which is bigger?"\n  * "Two"\n  - "One"\n  skill: "Size"\n}'
const replies = (...list: object[]) => `replies ${JSON.stringify(list)}`

let books: Shelf | null = null
const page = (n: number) => `page ${n}`
const shelf: Shelf = {
  files: ["Physics 12.pdf", "unit 3/notes.txt", "unit 3/graph.png", "locked.pdf"],
  async book(file) {
    if (file === "locked.pdf") throw new Error("it is locked")
    return { count: async () => 9, texts: async (first, last) => [page(first), page(last)], draw: async numbers => numbers.map(n => btoa(page(n))) }
  },
  bytes: async () => ({ size: 12, text: async () => "Newton's laws", base64: async () => "UE5H" }),
}

function open(config: PocketConfig | null = { preset: "custom", baseUrl: api.url, key: "sk-good", model: "fake-1" }) {
  const events: AgentEvent[] = []
  const spent: object[] = []
  const notes = new Map([["s1", "Knows vectors."]])
  const pocket = openPocket({
    config: () => config,
    tell: (_, event) => void events.push(event),
    spent: usage => void spent.push(usage),
    subject: id => (id === "s1" ? { name: "Physics" } : null),
    shelf: () => books,
    mathly: new Mathly(library.origin, vault, craft),
    notes: { read: id => notes.get(id) ?? "", write: (id, text) => (notes.set(id, text), null) },
  })
  const start: Open = { type: "open", chat: "c1", subject: "s1", provider: "claude", model: "sonnet", effort: "low", language: "en", notation: "latin", guess: true, pronouns: "" }
  const from = api.requests.length
  async function send(text: string, extra = {}) {
    const done = events.filter(({ type }) => type === "done").length
    pocket.post({ type: "send", chat: "c1", id: "m", text, language: "en", notation: "latin", ...extra })
    while (events.filter(({ type }) => type === "done").length === done) await Bun.sleep(5)
  }
  return { pocket, events, spent, notes, start, send, sent: () => api.requests.slice(from) }
}

const shape = (events: AgentEvent[]) => events.map(event => (event.type === "text" ? event.delta : event.type))

let o: ReturnType<typeof open>
beforeEach(() => {
  o = open()
  o.pocket.post(o.start)
})

test("teaches with the same instructions, notes and tools, knowing the books are away", async () => {
  expect(o.pocket.knows("c1")).toBe(false)
  await o.send(replies({ say: ["Hello", " there"] }))
  expect(o.pocket.knows("c1")).toBe(true)
  expect(shape(o.events)).toEqual(["ready", "Hello there", "done"])
  const [{ messages, model, tools }] = o.sent()
  expect(model).toBe("fake-1")
  expect(messages[0].content).toContain("You are Skyra, a calm tutor.")
  expect(messages[0].content).toContain('This chat is a lesson in the learner\'s subject "Physics"')
  expect(messages[0].content).toContain("Knows vectors.")
  expect(messages[1].content).toStartWith("<lesson_language>English</lesson_language>")
  const names = tools.map((tool: any) => tool.function.name)
  expect(names).toContain("show_scene")
  expect(names).toContain("ask_exercise")
  expect(names).toContain("work_example")
  expect(names).not.toContain("read_pages")
  expect(o.spent).toEqual([{ input: 10, cached: 3, output: 5, cost: 0.0001 }])
})

test("shows scenes and exercises checked by Limn, and gives a broken one back", async () => {
  await o.send(
    replies(
      { calls: [{ name: "show_scene", args: { teach: "Look here.", limn: "scene plane { nonsense" } }] },
      { calls: [{ name: "show_scene", args: { teach: "Look here.", limn: scene } }] },
      { calls: [{ name: "ask_exercise", args: { teach: "Now you.", limn: quiz } }] },
    ),
  )
  expect(shape(o.events)).toEqual(["ready", "drawing", "Look here.", "drawing", "scene", "drawing", "Now you.", "exercise", "done"])
  expect(o.sent()[1].messages.at(-1).content).toStartWith("Error: ")
  expect(o.events.find(event => event.type === "exercise")).toMatchObject({ exercise: { kind: "quiz", skill: "Size" } })
})

test("keeps the plan, saves notes under the subject, and takes photos", async () => {
  await o.send(replies({ calls: [{ name: "plan_lesson", args: { title: "Forces", concepts: ["Push", "Pull", "Weight"] } }, { name: "remember", args: { notes: "Likes scenes." } }] }, { say: ["Ready."] }))
  expect(o.events.find(event => event.type === "planned")).toMatchObject({ plan: { title: "Forces" } })
  expect(o.notes.get("s1")).toBe("Likes scenes.")
  await o.send(replies({ say: ["Here."], calls: [{ name: "mark_photo", args: { box: [0.1, 0.2, 0.5, 0.4] } }] }, { say: ["Check that line."] }), { photo: { data: "UEFHRQ==", working: true } })
  expect(o.events.find(event => event.type === "photo_mark")).toEqual({ type: "photo_mark", box: [0.1, 0.2, 0.5, 0.4] })
  expect(o.sent().at(-1).messages.some((message: any) => Array.isArray(message.content) && message.content.some((part: any) => part.type === "image_url"))).toBe(true)
})

test("stops, and says when the key is refused", async () => {
  const sending = o.send("slow")
  await Bun.sleep(300)
  o.pocket.post({ type: "stop", chat: "c1" })
  await sending
  expect(o.events.at(-1)).toMatchObject({ type: "done" })
  const refused = open({ preset: "custom", baseUrl: api.url, key: "sk-bad", model: "fake-1" })
  refused.pocket.post(refused.start)
  await refused.send("Hello")
  expect(refused.events.find(event => event.type === "error")).toEqual({ type: "error", kind: "signed_out" })
})

test("reads the learner's books when the phone can fetch them", async () => {
  books = shelf
  const reader = open()
  reader.pocket.post(reader.start)
  books = null
  const read = (file: string, pages?: string) => ({ name: "read_pages", args: { file, pages } })
  await reader.send(
    replies(
      { calls: [read("Physics 12.pdf")] },
      { calls: [read("Physics 12.pdf", "2-3"), read("unit 3/notes.txt")] },
      { calls: [read("locked.pdf", "1"), read("../secret.pdf", "1"), read("Physics 12.pdf", "12"), { name: "find_files", args: { words: "graph" } }] },
      { say: ["On page 2."] },
    ),
  )
  const { messages } = reader.sent().at(-1)
  expect(messages[0].content).toContain("- Physics 12.pdf\n- unit 3/notes.txt")
  expect(messages[0].content).not.toContain("call crop_figure")
  const answers = messages.filter(({ role }: any) => role === "tool").map(({ content }: any) => content)
  expect(answers[0]).toContain("is a PDF of 9 pages")
  expect(answers[1]).toContain("Pages 2-3 of Physics 12.pdf.")
  expect(answers[2]).toContain("Newton's laws")
  expect(answers[3]).toContain("could not open locked.pdf on the phone: it is locked. The learner can send a photo")
  expect(answers[4]).toContain("There is no file")
  expect(answers[5]).toContain("The file has 9 pages.")
  expect(answers[6]).toContain("- unit 3/graph.png")
  expect(reader.events.filter(({ type }) => type === "reading")).toEqual([{ type: "reading", page: 2, last: 3 }] as never)
  const pictures = messages.flatMap(({ content }: any) => (Array.isArray(content) ? content : [])).filter(({ type }: any) => type === "image_url")
  expect(pictures.map(({ image_url }: any) => image_url.url)).toEqual([2, 3].map(n => `data:image/jpeg;base64,${btoa(page(n))}`))
}, 20_000)

const slope = { kind: "lesson" as const, key: "slope-1", course: "c-alg", title: "Slope", courseTitle: "Algebra basics", subject: "math" }

test("teaches from Mathly's own lesson when the phone is signed in, and says so when it isn't", async () => {
  o = open()
  o.pocket.post({ ...o.start, mathly: true, bound: slope })
  await o.send(replies({ say: ["Hello"] }))
  expect(o.events).toEqual([{ type: "error", kind: "mathly_out" }, { type: "done", session: null }])
  expect(o.sent()).toHaveLength(0)

  vault.write(JSON.stringify(library.grant()))
  o = open()
  o.pocket.post({ ...o.start, mathly: true, bound: slope })
  await o.send(replies({ calls: [{ name: "read_mathly", args: { key: "lin-1" } }] }, { calls: [{ name: "plan_lesson", args: { title: "Slope", concepts: ["One", "Two", "Three"] } }] }, { say: ["Done"] }))
  const requests = o.sent()
  const system = requests[0].messages[0].content
  expect(system).toContain(slopeSource)
  expect(system).not.toContain("their computer is off")
  expect(requests.at(-1).messages.find(({ role }: any) => role === "tool").content).toContain("# Balancing an equation")
  expect(requests.map(({ messages }: any) => messages[0].content === system)).not.toContain(false)
})
