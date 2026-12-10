import { compileScene } from "./scene.ts"

const out = (msg: object) => process.stdout.write(JSON.stringify(msg) + "\n")
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))
const running = new Map<string, { stopped: boolean }>()
const books = new Map<string, string>()

const english = `Before I show you, make a guess. If a planet sits **twice as far** from the sun as Earth, is its year twice as long, more, or less?

Then check it. Drag the planet outward and watch its year.`

const englishAfter = `The rule behind it is $T^2 = r^3$, so $T = r^{3/2}$. Two things to notice:

- At $r = 2$ the year is $2^{1.5} \\approx 2.83$, more than twice as long.
- The magnetic quantum number $m_\\ell$ runs from $-\\ell$ to $\\ell$, and $\\frac{d}{t}$ sits on the line.`

const arabic = `قبل أن أشرح، خمّن أولاً. إذا كان كوكب أبعد عن الشمس بمرتين من الأرض، فهل تكون سنته أطول بمرتين، أم أكثر، أم أقل؟

حرّك الكوكب إلى الخارج وراقب طول سنته.`

const arabicAfter = `القانون الذي سنصل إليه هو $T^2 = r^3$، ومنه نجد أن $T = 2^{1.5} \\approx 2.83$ سنة.

- السرعة $v = \\frac{d}{t}$ حيث $d$ المسافة و $t$ الزمن.
- عدد الكم المغناطيسي $m_\\ell$ يأخذ القيم من $-\\ell$ إلى $\\ell$.`

const kepler = await compileScene(`scene plane {
  x: [0, 4]
  y: [0, 8]
  grid
  param r = 1 { range: [0.3, 4], step: 0.05 }
  curve year = x^1.5 { where: x > 0 }
  point planet = (r, r^1.5) { drag: x -> r, label: "\${fixed(r, 2)} AU, \${fixed(r^1.5, 2)} years" }
}`)

async function stream(chat: string, turn: { stopped: boolean }, body: string) {
  for (const word of body.split(/(?<=\s)/)) {
    if (turn.stopped) break
    out({ type: "text", chat, delta: word })
    await sleep(25 + Math.random() * 35)
  }
}

async function reply(chat: string, text: string) {
  const turn = { stopped: false }
  running.set(chat, turn)
  await sleep(900)
  if (books.has(chat)) {
    out({ type: "reading", chat, page: 2 })
    await sleep(1500)
  }
  const inArabic = /[؀-ۿ]/.test(text)
  await stream(chat, turn, inArabic ? arabic : english)
  if (!turn.stopped && "scene" in kepler) {
    out({ type: "drawing", chat })
    await sleep(700)
    out({ type: "scene", chat, scene: kepler.scene, title: inArabic ? "البعد عن الشمس وطول السنة" : "Distance from the sun and length of the year" })
    await sleep(300)
    await stream(chat, turn, inArabic ? arabicAfter : englishAfter)
  }
  if (books.has(chat)) out({ type: "place", chat, page: 2, topic: "Kepler's laws" })
  running.delete(chat)
  out({ type: "done", chat, session: `fake-${chat}` })
}

function hello() {
  const agent = process.env.SKYRA_FAKE_AGENT
  out({ type: "hello", claude: agent === "missing" ? null : "fake", version: "fake", signedIn: !agent })
}

hello()

for await (const line of console) {
  if (!line.trim()) continue
  const msg = JSON.parse(line)
  if (msg.type === "check" || msg.type === "signin") hello()
  if (msg.type === "open") {
    if (msg.book) books.set(msg.chat, msg.book)
    out({ type: "ready", chat: msg.chat, session: msg.resume ?? `fake-${msg.chat}`, model: "fake" })
  }
  if (msg.type === "send") reply(msg.chat, msg.text)
  if (msg.type === "stop") { const t = running.get(msg.chat); if (t) t.stopped = true }
}
