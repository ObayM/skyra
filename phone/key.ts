import { writeFileSync } from "node:fs"
import { startFakeApi } from "../../skyra/helper/test/fakes/openai.ts"
import { markKey, readHost } from "../../skyra/helper/src/phones.ts"

const hill = `scene plane {
  x: [0, 10]
  y: [0, 6]
  grid
  param a = 3 { range: [1, 9], step: 0.05 }
  curve h = 3 + 2*sin(x/2)
  point p = (a, 3 + 2*sin(a/2)) { drag: x -> a, label: "height \${fixed(3 + 2*sin(a/2), 1)}" }
}`
const quiz = `quiz {
  ask "Where is the top of the hill?"
  * "Where the slope is zero"
  - "Where the slope is largest" { why: "A large slope means you are still climbing." }
  skill: "Top of a hill"
}`
const said: [RegExp, object[]][] = [
  [/course_start/, [
    { calls: [{ name: "plan_lesson", args: { title: "Balancing an equation", concepts: ["Balance", "Both sides", "Checking"] } }] },
    { say: ["This one is straight from the course. What do you do to $x + 3 = 5$?"] },
  ]],
  [/hills/, [
    { calls: [{ name: "plan_lesson", args: { title: "Slopes on a hill", concepts: ["Height", "Slope", "Top of a hill"] } }] },
    { calls: [{ name: "show_scene", args: { teach: "Walk along the hill. **Drag the point** and watch the height, $h$.", limn: hill, title: "A hill" } }] },
    { say: ["Where does ", 400, "the height ", 400, "stop changing?"] },
  ]],
  [/open my book/, [
    { calls: [{ name: "read_pages", args: { file: "unit 1/hills.pdf", pages: "2" } }] },
    { say: ["On page 2 your book says the top is flat."] },
  ]],
  [/quiz me/, [{ calls: [{ name: "ask_exercise", args: { teach: "Now you try.", limn: quiz } }] }]],
  [/"result"/, [{ say: ["Yes. At the top ", 300, "the ground is flat."] }]],
]

export function startKey(dir: string, port: number, turn: (on: boolean) => void) {
  const api = startFakeApi({ models: [{ id: "lab/small", name: "Lab Small" }, { id: "lab/large", name: "Lab Large" }] })
  const script = (message: any) => {
    const found = message.role === "user" && said.find(([wanted]) => wanted.test(JSON.stringify(message.content).replaceAll('\\"', '"')))
    return found ? { role: "user", content: `replies ${JSON.stringify(found[1])}` } : message
  }
  const buttons: Record<string, () => void> = {
    "/off": () => turn(false),
    "/on": () => turn(true),
    "/send": () => {
      writeFileSync(`${dir}/api.json`, JSON.stringify({ preset: "custom", baseUrl: `http://127.0.0.1:${port}/v1`, key: "sk-good" }))
      markKey(dir, readHost(dir)!.phones[0]!.device, "asked")
    },
  }
  Bun.serve({
    hostname: "127.0.0.1",
    port,
    async fetch(request) {
      const { pathname } = new URL(request.url)
      if (pathname === "/kept") return Response.json(readHost(dir)?.phones[0]?.apiKey ?? "")
      if (buttons[pathname]) return buttons[pathname](), new Response("ok")
      const body = request.method === "POST" ? await request.json() : null
      const pictures = (body?.messages ?? []).flatMap((message: any) => (Array.isArray(message.content) ? message.content : [])).filter((part: any) => part.type === "image_url")
      console.log("key", pathname, body?.model ?? "", body?.messages.length ?? "", pictures.length, String(body?.messages[0].content).includes("<course_lesson>") ? "with the course lesson" : "")
      pictures.forEach((part: any, at: number) => writeFileSync(`${process.env.OUT ?? "."}/page-${at}.jpg`, Buffer.from(part.image_url.url.split(",")[1], "base64")))
      return fetch(api.url + pathname.replace("/v1", ""), { method: request.method, headers: { authorization: request.headers.get("authorization") ?? "", "content-type": "application/json" }, body: body && JSON.stringify({ ...body, messages: body.messages.map(script) }) })
    },
  })
}
