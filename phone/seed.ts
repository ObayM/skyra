import { createHash, randomBytes } from "node:crypto"
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { courseLessons } from "../../skyra/app/lesson.mjs"
import { made } from "../../skyra/app/reviews.mjs"
import { compileExercise } from "../../skyra/helper/src/exercise.ts"
import { startHost } from "../../skyra/helper/src/host.ts"
import nacl from "../../skyra/helper/vendor/nacl.js"
import { algebra, slopeSource } from "../../skyra/helper/test/fakes/courses.ts"
import { linkOf, proven } from "../../skyra/helper/src/phones.ts"
import { compileScene } from "../../skyra/helper/src/scene.ts"
import { serve } from "../../skyra/server/main.ts"
import { pdfOf } from "./book.ts"
import { startKey } from "./key.ts"

const out = process.env.OUT ?? "."
const language = process.env.SEED_LANGUAGE ?? "en"
const release = Buffer.from("not a real app")
const sum = createHash("sha256").update(release).digest("hex")
mkdirSync(`${out}/app`, { recursive: true })
writeFileSync(`${out}/app/${sum}.apk`, release)
writeFileSync(`${out}/app/android.json`, JSON.stringify({ version: "9.9.9", build: 999999, sha256: sum, size: release.length }))
const { server } = serve({ db: ":memory:", secret: "lab", port: 8787, mail: async () => {}, newCode: () => "123456", now: Date.now, blobs: `${out}/blobs`, app: `${out}/app` } as any)

const part = (key: string, title: string, unit: string, practice = false) => ({ key, title, summary: null, unit, practice })
const circuits = [
  { id: "c-circuits", name: "Simple circuits", summary: "Current, voltage and what slows them down.", lang: "en", subject: "physics", lessons: [part("circ-1", "What current is", "Current"), part("circ-2", "Voltage as a push", "Current"), part("circ-3", "Resistance", "Ohm's law"), part("circ-4", "Mixed practice", "Ohm's law", true)] },
  { id: "c-dawair", name: "دوائر بسيطة", summary: "التيار والجهد وما يبطئهما.", lang: "ar", subject: "physics", lessons: [part("ar-circ-1", "ما هو التيار", "التيار"), part("ar-circ-2", "الجهد كدفعة", "التيار"), part("ar-circ-3", "المقاومة", "قانون أوم"), part("ar-circ-4", "تدريب متنوع", "قانون أوم", true)] },
]
const jabr = { id: "c-jabr", name: "أساسيات الجبر", summary: "المعادلات والرسوم البيانية.", lang: "ar", subject: "math", lessons: [part("ar-lin-1", "موازنة المعادلة", "المعادلات"), part("ar-lin-2", "معادلات من خطوتين", "المعادلات"), part("ar-slope-1", "الميل", "الرسوم البيانية")] }
const courses = [algebra, jabr, ...circuits]
Bun.serve({
  hostname: "127.0.0.1",
  port: 8789,
  fetch(request) {
    const { pathname } = new URL(request.url)
    console.log("courses", pathname)
    if (pathname === "/api/library/courses") return Response.json({ courses })
    const found = courses.flatMap(({ lessons }) => lessons).find(({ key }) => pathname === `/api/library/lessons/${key}`)
    if (!found) return new Response("No such lesson", { status: 404 })
    return new Response(`# ${found.title}\nkey: ${found.key}\n\n## Source\n\`\`\`limn\n${slopeSource}\n\`\`\``)
  },
})

const call = async (method: string, path: string, body?: object, token?: string) => {
  const response = await fetch(`http://127.0.0.1:${server.port}${path}`, { method, headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: body && JSON.stringify(body) })
  if (!response.ok) throw new Error(`${path} ${response.status} ${await response.text()}`)
  return response.json() as Promise<any>
}
const drawn = (compiled: any) => {
  if (compiled.error) throw new Error(compiled.error)
  return compiled.scene
}

const orbit = drawn(await compileScene(`scene plane {
  x: [0, 4]
  y: [0, 8]
  grid
  param r = 1 { range: [0.3, 4], step: 0.05 }
  curve year = x^1.5 { where: x > 0 }
  point planet = (r, r^1.5) { drag: x -> r, label: "\${fixed(r, 2)} AU, \${fixed(r^1.5, 2)} years" }
}`))
const slope = drawn(await compileScene(`scene plane {
  x: [-3, 3]
  y: [-1, 6]
  grid
  param a = 1 { range: [-2, 2], step: 0.05 }
  curve f = x^2
  point p = (a, a^2) { drag: x -> a, label: "slope \${fixed(2*a, 2)}" }
  curve t = 2*a*(x - a) + a^2
}`))
const picture = new URL("../../skyra/mobile/assets/icon.png", import.meta.url).pathname
mkdirSync(`${process.env.SKYRA_DATA}/figures`, { recursive: true })
copyFileSync(picture, `${process.env.SKYRA_DATA}/figures/icon.png`)
const pictured = drawn(await compileScene(`scene plane {
  x: [0, 6]
  y: [0, 6]
  image pic = (1.5, 1.5) { w: 3, h: 3, src: "/figures/icon.png", alt: "The app icon" }
  point p = (4.5, 4.5) { label: "corner" }
}`))
const pose = async (block: string, guess = false) => {
  const compiled: any = await compileExercise(block, guess)
  if (compiled.error) throw new Error(compiled.error)
  return compiled
}

const now = Date.now()
const old = new Date(now - 9 * 86_400_000)
const records: object[] = []
const put = (kind: string, id: string, data: object, at = now) => records.push({ kind, id, at, deleted: false, data })
const scheduled = ["last", "due", "stability", "difficulty", "reps", "lapses", "reviewed"]
const card = (id: string, fields: object) => put("card", id, Object.fromEntries(Object.entries(made(fields, id, old)).filter(([key]) => !scheduled.includes(key))))

put("setting", "interfaceLanguage", { value: language })
put("subject", "calc", { id: "calc", name: "Calculus", created: old.toISOString() })
put("subject", "fizya", { id: "fizya", name: "الفيزياء", created: new Date(now - 8 * 86_400_000).toISOString(), notation: "book" })
const held = circuits.find(({ lang }) => lang === language)!
const finished = Object.fromEntries(held.lessons.slice(0, 2).map(({ key }, missed) => [key, { at: old.toISOString(), missed }]))
put("subject", "circuits", { id: "circuits", name: held.name, created: new Date(now).toISOString(), mathly: { course: held.id, title: held.name, subject: held.subject }, lessons: courseLessons(held), finished })
card("c1", { subject: "calc", chat: "l1", concept: "Derivative as slope", front: "What does $f'(a)$ tell you about the graph of $f$ at $x = a$?", back: "The slope of the tangent line there.\n\nFor $f(x) = x^2$ it is $f'(a) = 2a$.", backScene: slope })
card("c2", { subject: "fizya", chat: "l2", concept: "قانون كبلر الثالث", front: "ما العلاقة بين زمن دورة الكوكب $T$ وبعده عن الشمس $r$؟", back: "مربع الزمن يتناسب مع مكعب البعد:\n\n$$T^2 = r^3$$\n\nعندما $r = 4$ يكون $T = \\sqrt{64} = 8$ سنوات." })
card("c3", { subject: "calc", chat: "l1", concept: "Product rule", front: "Differentiate $u(x) \\cdot v(x)$.", back: "$$\\frac{d}{dx}(uv) = u'v + uv'$$" })
card("c4", { subject: "", chat: "", concept: "Kepler's third law", front: "Move the planet. How does the year grow with distance?", frontScene: orbit, back: "Faster than the distance: $T = r^{3/2}$." })
card("c5", { subject: "fizya", chat: "l2", concept: "السرعة المتوسطة", front: "كيف تحسب السرعة المتوسطة $v$؟", back: "$$v = \\frac{d}{t}$$\n\nحيث $d$ المسافة و $t$ الزمن." })

const lesson = async (id: string, header: object, messages: object[], at: number) => {
  put("chat", id, { id, named: true, archived: false, pinned: false, created: old.toISOString(), updated: new Date(at).toISOString(), ...header }, at)
  messages.forEach((message, pos) => put("message", `${id}-${pos}`, { chat: id, message: { id: `${id}-${pos}`, pos, ...message } }, at))
}
const quiz = await pose(`quiz {
  ask "Where is the slope of $x^2$ zero?"
  * "At the bottom, $x = 0$"
  - "At $x = 1$" { why: "The slope there is $2$. Where is the curve flat?" }
  - "Nowhere" { why: "Look at the lowest point. Which way does the curve go there?" }
  hint "The tangent is flat at that point."
  skill: "Derivative as slope"
}`)
const numeric = await pose(`numeric {
  ask "يدور مسبار حول الشمس على بعد $4$ وحدات فلكية. كم طول سنته؟"
  answer: 8
  expect: 4^1.5
  tolerance: 0.05
  unit: "سنوات"
  wrong 64 "رفعت 4 إلى القوة الثالثة. ما الخطوة التالية؟"
  hint "ارفع البعد إلى القوة الثالثة، ثم خذ الجذر التربيعي."
  skill: "قانون كبلر الثالث"
}`)
const ideas = ["Derivative as slope", "Tangent line", "Product rule", "Where the slope is zero", "Velocity"]
await lesson("l1", { title: "Derivatives as slopes", subject: "calc", language: "en", plan: { title: "Derivatives as slopes", concepts: ideas.map(name => ({ name })) } }, [
  { role: "learner", text: "teach me what a derivative is" },
  { role: "agent", text: "Pick a point on $y = x^2$ and zoom in. Close up, the curve looks like a straight line. **The derivative is the slope of that line.**\n\nDrag the point and watch the slope." },
  { role: "scene", title: "Slope of a curve", scene: slope },
  { role: "agent", text: "You saw it: on the right the line climbs, on the left it falls. At $x = a$ the slope is\n\n$$f'(a) = \\lim_{h \\to 0} \\frac{f(a+h) - f(a)}{h} = 2a$$\n\nNow try one." },
  { role: "exercise", pose: quiz },
  { role: "scene", title: "A picture", scene: pictured },
  { role: "agent", text: "The same idea works for motion. If position is $s(t)$, then $s'(t)$ is velocity.\n\n- A steep position graph means fast.\n- A flat one means standing still." },
], now - 3_600_000)
await lesson("l2", { title: "قانون كبلر الثالث", subject: "fizya", language: "ar" }, [
  { role: "learner", text: "اشرح لي قانون كبلر الثالث" },
  { role: "agent", text: "قبل أن أشرح، خمّن أولًا. إذا كان كوكب أبعد عن الشمس بمرتين من الأرض، فهل تكون سنته أطول بمرتين، أم أكثر، أم أقل؟\n\nحرّك الكوكب إلى الخارج وراقب طول سنته." },
  { role: "scene", title: "سنة الكوكب", scene: orbit },
  { role: "agent", text: "القانون هو $T^2 = r^3$، ومنه نجد أن\n\n$$T = \\sqrt{r^3} = r^{\\frac{3}{2}}$$\n\nعندما $r = 2$ يكون $T \\approx 2.83$ سنة." },
  { role: "exercise", pose: numeric },
], now - 7_200_000)
ideas.slice(0, 4).forEach((skill, i) => put("star", `s${i + 1}`, { skill, chat: "l1", sky: "calc", at: new Date(old.getTime() + i * 60_000).toISOString() }))
;["قانون كبلر الثالث", "السرعة المتوسطة"].forEach((skill, i) => put("star", `k${i + 1}`, { skill, chat: "l2", sky: "fizya", at: new Date(old.getTime() + i * 60_000).toISOString() }))

await call("POST", "/v1/code", { email: "learner@example.com" })
const { token } = await call("POST", "/v1/verify", { email: "learner@example.com", code: "123456", device: "lab" })
const bytes = readFileSync(picture)
const sha = createHash("sha256").update(bytes).digest("hex")
const sent = await fetch(`http://127.0.0.1:${server.port}/v1/blobs/${sha}`, { method: "PUT", headers: { authorization: `Bearer ${token}` }, body: bytes })
if (!sent.ok) throw new Error(`blob ${sent.status}`)
put("file", "figures/icon.png", { subject: "figures", path: "icon.png", sha, size: bytes.length })
const book = pdfOf(["Contents", "The top of a hill is flat"])
const bookSha = createHash("sha256").update(book).digest("hex")
const kept = await fetch(`http://127.0.0.1:${server.port}/v1/blobs/${bookSha}`, { method: "PUT", headers: { authorization: `Bearer ${token}` }, body: book })
if (!kept.ok) throw new Error(`book ${kept.status}`)
put("file", "calc/unit 1/hills.pdf", { subject: "calc", path: "unit 1/hills.pdf", sha: bookSha, size: book.length })
await call("POST", "/v1/sync", { since: 0, changes: records }, token)

const { id, code, device } = await call("POST", "/v1/pair", {}, token)
const secret = randomBytes(32).toString("base64url")
const base64url = (bytes: Uint8Array) => Buffer.from(bytes).toString("base64url")
const keys = nacl.box.keyPair()
const dir = process.env.SKYRA_DATA!
const subjects = [["calc", "Calculus"], ["fizya", "الفيزياء"]].map(([id, name]) => ({ id, name, folder: `${dir}/books-${id}`, created: old.toISOString() }))
subjects.forEach(({ folder }) => mkdirSync(folder, { recursive: true }))
writeFileSync(`${dir}/account.json`, JSON.stringify({ token, email: "learner@example.com" }))
writeFileSync(`${dir}/subjects.json`, JSON.stringify({ subjects }))
writeFileSync(`${out}/link`, linkOf({ code, host: device, key: base64url(keys.publicKey), secret, name: "lab" }))
console.log("seeded", records.length)

while (true) {
  await Bun.sleep(3000)
  const pair = await call("GET", `/v1/pair/${id}`, undefined, token)
  if (pair.state !== "claimed") continue
  console.log("claimed by", pair.name, "proof", proven(secret, pair.key, pair.proof))
  const phones = [{ device: pair.device, name: pair.name, key: pair.key, at: "" }]
  writeFileSync(`${dir}/host.json`, JSON.stringify({ publicKey: base64url(keys.publicKey), secretKey: base64url(keys.secretKey), phones }))
  const wake = () => startHost({ dir, server: `http://127.0.0.1:${server.port}`, command: [process.execPath, new URL("../../skyra/helper/src/fake.ts", import.meta.url).pathname] })
  let host = wake()
  startKey(dir, 8788, on => (on ? (host = wake()) : host.stop()))
  break
}
let seen = 0
while (true) {
  await Bun.sleep(2000)
  const { changes } = await call("POST", "/v1/sync", { since: 0, changes: [] }, token)
  const answers = changes.filter((change: any) => change.kind === "review")
  if (answers.length !== seen) console.log("answers on the server", answers.map((answer: any) => (answer.deleted ? "undone" : `${answer.data.card}:${answer.data.grade}`)).join(" "))
  seen = answers.length
}
