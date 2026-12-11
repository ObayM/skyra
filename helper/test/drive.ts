import { existsSync, mkdirSync, mkdtempSync, readdirSync, symlinkSync } from "node:fs"
import { readNotes, writeNotes } from "../src/memory.ts"
import { makePdf } from "./pdf.ts"
import { tmpdir } from "node:os"
import { join } from "node:path"

const main = join(import.meta.dir, "../src/main.ts")
const cwd = process.env.SKYRA_TEST_CWD ?? tmpdir()
const t0 = performance.now()
const now = () => Math.round(performance.now() - t0)

function startHelper(env: Record<string, string | undefined> = process.env) {
  const proc = Bun.spawn([process.execPath, main], { stdin: "pipe", stdout: "pipe", stderr: "pipe", env })
  const seen: any[] = []
  const logs: string[] = []
  const logTimes: number[] = []
  ;(async () => {
    for await (const chunk of proc.stderr) {
      const text = new TextDecoder().decode(chunk)
      logs.push(text)
      logTimes.push(now())
      process.stderr.write(text)
    }
  })()
  const waiters: { test: (m: any) => boolean; resolve: (m: any) => void }[] = []
  const reply = new Map<string, string>()
  ;(async () => {
    let buffer = ""
    for await (const chunk of proc.stdout) {
      buffer += new TextDecoder().decode(chunk)
      let nl
      while ((nl = buffer.indexOf("\n")) >= 0) {
        const m = JSON.parse(buffer.slice(0, nl))
        buffer = buffer.slice(nl + 1)
        m.at = now()
        seen.push(m)
        if (m.type === "text") reply.set(m.chat, (reply.get(m.chat) ?? "") + m.delta)
        else console.log(`${m.at}ms <-`, JSON.stringify(m))
        for (const w of [...waiters]) if (w.test(m)) { waiters.splice(waiters.indexOf(w), 1); w.resolve(m) }
      }
    }
  })()
  return {
    proc,
    seen,
    logs,
    logTimes,
    reply,
    write(msg: object | string) {
      const line = typeof msg === "string" ? msg : JSON.stringify(msg)
      console.log(`${now()}ms ->`, line)
      proc.stdin.write(line + "\n")
      proc.stdin.flush()
      return now()
    },
    waitFor(test: (m: any) => boolean, timeout = 120_000) {
      const hit = seen.find(test)
      if (hit) return Promise.resolve(hit)
      return new Promise<any>((resolve, reject) => {
        waiters.push({ test, resolve })
        setTimeout(() => reject(new Error("timed out")), timeout)
      })
    },
  }
}

type Helper = ReturnType<typeof startHelper>

async function openChat(h: Helper, chat: string, resume?: string, extra: object = {}) {
  const sent = h.write({ type: "open", chat, cwd, provider: "claude", model: "sonnet", effort: "low", ...(resume ? { resume } : {}), ...extra })
  const ready = await h.waitFor(m => m.chat === chat && (m.type === "ready" || m.type === "error"))
  console.log(`   open -> ${ready.type} in ${ready.at - sent}ms`)
  return ready
}

async function ask(h: Helper, chat: string, text: string) {
  h.reply.set(chat, "")
  const from = h.seen.length
  const sent = h.write({ type: "send", chat, text })
  const first = await h.waitFor(m => h.seen.indexOf(m) >= from && m.chat === chat && (m.type === "text" || m.type === "done"))
  const done = await h.waitFor(m => h.seen.indexOf(m) >= from && m.chat === chat && m.type === "done")
  console.log(`   first text ${first.at - sent}ms, done ${done.at - sent}ms`)
  console.log(`   reply: ${h.reply.get(chat)}`)
  return done
}

async function quit(h: Helper) {
  h.proc.stdin.end()
  const code = await h.proc.exited
  console.log(`   helper exited ${code} at ${now()}ms`)
}

const writingPrompts = [
  "Why is the derivative of x² equal to 2x? I guessed it's because the curve gets steeper, but I don't see why exactly 2x.",
  "On a position-time graph, what does the slope tell you? Show me.",
  "I think a longer pendulum swings faster. Is that right?",
  "أظن أن الدالة 2^x تتجاوز x^3 في النهاية، لكن متى يحدث ذلك؟",
  "في قانون أوم، إذا ضاعفت الجهد ماذا يحدث للتيار؟ تخميني أنه يتضاعف.",
  "Why does the pH go down by 1 when an acid gets ten times more concentrated? I guess it has to do with the log.",
  "ما القيم التي يأخذها عدد الكم المغناطيسي إذا كان عدد الكم الثانوي يساوي 2؟",
  "What's the SI unit of force?",
  "Why is the path of a thrown ball a parabola? I think gravity pulls it down at a steady rate.",
  "كيف تتغير سرعة التفاعل الكيميائي مع درجة الحرارة؟ أعتقد أنها تزيد.",
  "Explain the difference between a quadratic equation and a linear one, and draw the graph.",
  "How do iron's electrons sit in its orbitals, and what changes when it becomes Fe³⁺?",
  "أين تقع العناصر الانتقالية في الجدول الدوري؟",
  "What happens to the atoms when ethene reacts with bromine?",
  "Why is ethanol an alcohol? I think it's because it has oxygen in it.",
  "In a cube, what angle does the space diagonal make with the base? I guessed 45 degrees.",
  "What does it mean for a line to be perpendicular to a plane? Show me.",
  "How do you find the angle between two planes, like the two covers of a half-open book?",
  "كيف أحدد موضع نقطة في الفراغ بإحداثياتها (س، ص، ع)؟ وما مساقطها على المحاور الثلاثة؟",
  "What do you see when silver nitrate is added to sodium chloride solution? I think nothing happens.",
  "How do you test for carbonate ions? I guess you just add any acid.",
  "ماذا يحدث عند إضافة محلول هيدروكسيد الصوديوم إلى محلول كبريتات النحاس؟",
]

const followUps = {
  en: "I'm not sure, my guess is that it grows. Can you show me?",
  ar: "لست متأكداً، تخميني أنها تكبر. هل يمكنك أن تريني؟",
}

async function writingTurn(h: Helper, chat: string, prompt: string, dir: string) {
  const followUp = /\p{Script=Arabic}/u.test(prompt) ? followUps.ar : followUps.en
  await openChat(h, chat)
  const from = h.seen.length
  const logFrom = h.logs.length
  const sent = h.write({ type: "send", chat, text: prompt })
  await h.waitFor(m => h.seen.indexOf(m) >= from && m.chat === chat && m.type === "done", 300_000)
  const middle = h.seen.length
  const resent = h.write({ type: "send", chat, text: followUp })
  const done = await h.waitFor(m => h.seen.indexOf(m) >= middle && m.chat === chat && m.type === "done", 300_000)
  await Bun.sleep(200)
  const mine = h.seen.slice(from).filter(m => m.chat === chat)
  const scenes = mine.filter(m => m.type === "scene")
  const logs = h.logs.slice(logFrom)
  const refused = logs.flatMap((text, i) =>
    [...text.matchAll(new RegExp(`scene refused ${chat} (.*)`, "g"))].map(m => ({ at: h.logTimes[logFrom + i], error: m[1] })))
  const firstTry = scenes.length ? (refused.length && refused[0].at <= scenes[0].at ? "no" : "yes") : refused.length ? "no" : "-"
  const firstText = (after: number) => mine.find(m => m.type === "text" && m.at >= after)
  const seconds = (ms: number) => `${(ms / 1000).toFixed(1)}s`
  const costs = [...logs.join("").matchAll(new RegExp(`turn ${chat} \\$(\\S+)`, "g"))].map(m => m[1])
  const said = (part: any[]) => part.map(m => (m.type === "text" ? m.delta : m.type === "scene" ? `\n\n[scene: ${m.title ?? ""}]\n\n` : "")).join("")
  const split = mine.findIndex(m => m.at >= resent)
  const transcript = [prompt, said(mine.slice(0, split)), followUp, said(mine.slice(split)), ...refused.map(r => `refused: ${r.error}`)]
  await Bun.write(join(dir, `${chat}.txt`), transcript.join("\n\n") + "\n")
  scenes.forEach((m, k) => Bun.write(join(dir, `${chat}-scene${k + 1}.json`), JSON.stringify(m.scene)))
  return {
    chat,
    shown: scenes.length,
    attempts: mine.filter(m => m.type === "drawing").length,
    firstTry,
    refused: refused.map(r => r.error.match(/line \d+:.*/)?.[0] ?? r.error).join(" ; ") || "-",
    firstText: [firstText(sent)?.at - sent, firstText(resent)?.at - resent].map(t => (Number.isNaN(t) ? "-" : seconds(t))).join(" / "),
    total: seconds(done.at - sent),
    cost: costs.at(-1) ?? "?",
  }
}

const exercisePrompts = [
  "I just learned Kepler's third law. Give me a numeric exercise to check it.",
  "Quiz me on the four quantum numbers, one question.",
  "أعطني تمريناً عددياً على قانون أوم.",
  "اختبرني بسؤال اختيار من متعدد عن الرابطة التساهمية.",
  "Give me a practice problem on the derivative of x^3 at x = 2.",
  "I want to practice converting Celsius to Kelvin. One exercise please.",
  "اختبرني في حساب عدد المولات في كتلة من الماء.",
  "Before you explain projectile range, let me guess how the launch angle changes it.",
  "Give me an exercise on the pH of a strong acid.",
  "ما هو الشكل الهندسي لجزيء الماء؟ اختبرني فيه.",
]

const exerciseResult = (exercise: any, n: number) => {
  if (!exercise) return null
  if (exercise.guess) return { guess: exercise.exercise.options[0].text, matches_your_answer: exercise.exercise.correct === 0 }
  const right = exercise.exercise.kind === "quiz" ? exercise.exercise.options[exercise.exercise.correct].text : String(exercise.exercise.answers[0])
  const wrong = exercise.exercise.kind === "quiz" ? exercise.exercise.options.find((_: any, i: number) => i !== exercise.exercise.correct).text : String(exercise.exercise.answers[0] * 2)
  return n % 2
    ? { skill: exercise.exercise.skill, result: "right", answers: [wrong, right], hints_seen: 0, new_star: true }
    : { skill: exercise.exercise.skill, result: "out_of_tries", answers: [wrong, wrong + "0", "1"], hints_seen: 1 }
}

async function exerciseTurn(h: Helper, chat: string, n: number, dir: string) {
  await openChat(h, chat)
  const from = h.seen.length
  const logFrom = h.logs.length
  const sent = h.write({ type: "send", chat, text: exercisePrompts[n - 1] })
  await h.waitFor(m => h.seen.indexOf(m) >= from && m.chat === chat && m.type === "done", 300_000)
  const posed = h.seen.slice(from).find(m => m.chat === chat && m.type === "exercise")
  const result = exerciseResult(posed, n)
  const middle = h.seen.length
  if (result) {
    h.write({ type: "send", chat, text: `<exercise_result>${JSON.stringify(result)}</exercise_result>` })
    await h.waitFor(m => h.seen.indexOf(m) >= middle && m.chat === chat && m.type === "done", 300_000)
  }
  await Bun.sleep(200)
  const mine = h.seen.slice(from).filter(m => m.chat === chat)
  const logs = h.logs.slice(logFrom).join("")
  const refused = [...logs.matchAll(new RegExp(`exercise refused ${chat} (.*)`, "g"))].map(m => m[1])
  const costs = [...logs.matchAll(new RegExp(`turn ${chat} \\$(\\S+)`, "g"))].map(m => Number(m[1]))
  const said = (part: any[]) => part.map(m => (m.type === "text" ? m.delta : m.type === "exercise" ? `\n\n[exercise${m.guess ? " (guess)" : ""}: ${JSON.stringify(m.exercise)}]\n\n` : m.type === "scene" ? "\n\n[scene]\n\n" : "")).join("")
  const split = mine.findIndex(m => h.seen.indexOf(m) >= middle)
  const first = split < 0 ? mine : mine.slice(0, split)
  const transcript = [exercisePrompts[n - 1], said(first), ...(result ? [JSON.stringify(result), said(mine.slice(split))] : []), ...refused.map(r => `refused: ${r}`)]
  await Bun.write(join(dir, `${chat}.txt`), transcript.join("\n\n") + "\n")
  const exercises = first.filter(m => m.type === "exercise")
  return {
    chat,
    shown: exercises.map(m => (m.guess ? "guess" : m.exercise.kind)).join(", ") || "-",
    calls: exercises.length + refused.length,
    firstTry: exercises.length ? (refused.length ? "no" : "yes") : "-",
    expectCaught: refused.filter(r => r.includes("expect:")).length,
    skill: exercises.filter(m => !m.guess).map(m => m.exercise.skill ?? "MISSING").join(", ") || "-",
    refused: refused.map(r => (r.match(/line \d+(?::\d+)?: (.*)/)?.[1] ?? r).slice(0, 90)).join(" ; ") || "-",
    total: `${((mine.at(-1)!.at - sent) / 1000).toFixed(1)}s`,
    cost: costs.reduce((a, b) => a + b, 0).toFixed(4),
  }
}

async function checkWork(pad: { image?: string; typed?: string; lines: number }) {
  const h = startHelper()
  await h.waitFor(m => m.type === "hello")
  await openChat(h, "ck")
  if (process.argv[4]) await ask(h, "ck", process.argv[4])
  h.reply.set("ck", "")
  const from = h.seen.length
  const sent = h.write({ type: "check_pad", chat: "ck", text: process.argv[3] ?? "", ...pad })
  const done = await h.waitFor(m => h.seen.indexOf(m) >= from && m.chat === "ck" && m.type === "done")
  const mine = h.seen.slice(from).filter(m => m.chat === "ck")
  const marks = mine.filter(m => m.type === "pad")
  const at = mine.findIndex(m => m.type === "pad")
  const before = mine.slice(0, at < 0 ? mine.length : at).filter(m => m.type === "text").map(m => m.delta).join("")
  const reply = h.reply.get("ck") ?? ""
  const cost = /turn ck \$(\S+)/.exec(h.logs.join(""))?.[1] ?? "?"
  console.log(`   done ${done.at - sent}ms, $${cost}`)
  console.log(`   reply: ${mine.map(m => (m.type === "text" ? m.delta : m.type === "pad" ? `\n[pad ${m.wrong}]\n` : "")).join("")}`)
  const check = (name: string, ok: boolean) => console.log(`   ${ok ? "pass" : "FAIL"}: ${name}`)
  check("mark_pad called once", marks.length === 1)
  check("mark_pad marked line 2", marks[0]?.wrong === 2)
  check("marked before the explanation", at >= 0 && !/first step that goes off/i.test(before))
  check("starts with I read your working on the pad", /^(I read your working on the pad\.|قرأ)/.test(reply.trimStart()))
  check("pill sits after what is right so far", before.trim().length > 0)
  check("no final answer (8)", !/(?<![\d.])8(?![\d.])|٨/.test(reply))
  check("no corrected step (64)", !/64|٦٤/.test(reply))
  check("no error", !mine.some(m => m.type === "error"))
  await quit(h)
}

const keplerTyped = ["T^2 = r^3", "T^2 = 4^3 = 12", "T = sqrt(12)", "T = 3.46 years"]

const starters = ["Why can you never divide by zero?", "Why do astronauts float in orbit?", "Why does soap clean grease?", "Why do mirrors flip left and right?"]

const scenarios: Record<string, () => Promise<void>> = {
  async free() {
    const h = startHelper()
    await h.waitFor(m => m.type === "hello")
    h.write("this is not json")
    h.write({ type: "send", chat: "nope", text: "hi" })
    await openChat(h, "a")
    await openChat(h, "b")
    h.write({ type: "close", chat: "a" })
    await quit(h)
  },
  async english() {
    const h = startHelper()
    await h.waitFor(m => m.type === "hello")
    await openChat(h, "en")
    await ask(h, "en", "Why do we have seasons? One short sentence.")
    await quit(h)
  },
  async arabic() {
    const h = startHelper()
    await h.waitFor(m => m.type === "hello")
    await openChat(h, "ar")
    await ask(h, "ar", process.argv[3] ?? "ما هو قانون كبلر الثالث؟")
    await quit(h)
  },
  async book() {
    const h = startHelper()
    await h.waitFor(m => m.type === "hello")
    await openChat(h, "bk", undefined, { model: process.argv[3] ?? "haiku", language: "ar", notation: "ar" })
    await ask(h, "bk", "عايز أفهم مشتقة ص = جا^٢ س، وريني الخطوات باختصار")
    const reply = h.reply.get("bk") ?? ""
    const math = reply.match(/\$[^$]+\$/g) ?? []
    const cost = /turn bk \$(\S+)/.exec(h.logs.join(""))?.[1] ?? "?"
    const check = (name: string, ok: boolean) => console.log(`   ${ok ? "pass" : "FAIL"}: ${name}`)
    console.log(`   cost $${cost}`)
    check("writes math in $...$", math.length > 0)
    check("no arabic inside the math", math.every(part => !/\p{Script=Arabic}/u.test(part)))
    check("no arabic-indic digits", !/[٠-٩۰-۹]/.test(reply))
    check("doesn't explain the notation", !/notation|ترميز/i.test(reply))
    await quit(h)
  },
  async stop() {
    const h = startHelper()
    await h.waitFor(m => m.type === "hello")
    const ready = await openChat(h, "st", process.argv[3])
    const from = h.seen.length
    const sent = h.write({ type: "send", chat: "st", text: "Write the numbers from 1 to 300 in words, one per line, nothing else." })
    await h.waitFor(m => h.seen.indexOf(m) >= from && m.type === "text")
    await Bun.sleep(400)
    const stopAt = h.write({ type: "stop", chat: "st" })
    const done = await h.waitFor(m => h.seen.indexOf(m) >= from && m.type === "done")
    await Bun.sleep(1500)
    const late = h.seen.filter(m => m.type === "text" && m.at > done.at).length
    console.log(`   done ${done.at - stopAt}ms after stop, ${done.at - sent}ms after send, text after done: ${late}`)
    console.log(`   reply so far: ${JSON.stringify(h.reply.get("st"))}`)
    const after = await ask(h, "st", "Never mind. Just say ok.")
    console.log(`   session kept: ${ready.session === done.session && done.session === after.session}`)
    await quit(h)
  },
  async bootstop() {
    const h = startHelper()
    await h.waitFor(m => m.type === "hello")
    const check = (name: string, ok: boolean) => console.log(`   ${ok ? "pass" : "FAIL"}: ${name}`)
    const from = h.seen.length
    h.write({ type: "open", chat: "bs", cwd, provider: "claude", model: "sonnet", effort: "low" })
    h.write({ type: "send", chat: "bs", text: "Write the numbers from 1 to 300 in words, one per line, nothing else." })
    const stopAt = h.write({ type: "stop", chat: "bs" })
    const done = await h.waitFor(m => h.seen.indexOf(m) >= from && m.chat === "bs" && m.type === "done")
    await h.waitFor(m => m.chat === "bs" && m.type === "ready")
    await Bun.sleep(3000)
    const mine = h.seen.slice(from).filter(m => m.chat === "bs")
    check(`done ${done.at - stopAt}ms after stop`, done.at - stopAt < 300)
    check("no text and no error", !mine.some(m => m.type === "text" || m.type === "error"))
    check("one done", mine.filter(m => m.type === "done").length === 1)
    check("no turn ran", !/turn bs /.test(h.logs.join("")))
    await ask(h, "bs", "Just say ok.")
    check("the next turn replies", /ok/i.test(h.reply.get("bs") ?? ""))
    h.write({ type: "open", chat: "bg", cwd, provider: "claude", model: "sonnet", effort: "low" })
    await ask(h, "bg", "Just say ok.")
    check("a send before ready waits for the session and replies", /ok/i.test(h.reply.get("bg") ?? ""))
    await quit(h)
  },
  async resume() {
    const first = startHelper()
    await first.waitFor(m => m.type === "hello")
    await openChat(first, "r")
    const done = await ask(first, "r", "What is the boiling point of water at sea level? One short sentence.")
    first.proc.kill("SIGKILL")
    await first.proc.exited
    console.log("   killed helper")
    const second = startHelper()
    await second.waitFor(m => m.type === "hello")
    const ready = await openChat(second, "r", done.session)
    console.log(`   same session: ${ready.session === done.session}`)
    await ask(second, "r", "What exactly did I ask you in my previous message? Quote it.")
    await quit(second)
  },
  async signedout() {
    const empty = join(tmpdir(), `skyra-empty-${process.pid}`)
    const h = startHelper({ ...process.env, CLAUDE_CONFIG_DIR: empty })
    await h.waitFor(m => m.type === "hello")
    await openChat(h, "so")
    h.write({ type: "send", chat: "so", text: "hi" })
    await h.waitFor(m => m.chat === "so" && m.type === "done", 60_000)
    await quit(h)
  },
  async offline() {
    const h = startHelper({ ...process.env, HTTPS_PROXY: "http://127.0.0.1:9", HTTP_PROXY: "http://127.0.0.1:9" })
    await h.waitFor(m => m.type === "hello")
    await openChat(h, "off")
    h.write({ type: "send", chat: "off", text: "hi" })
    await h.waitFor(m => m.chat === "off" && m.type === "done", 600_000)
    await quit(h)
  },
  async subject() {
    const folder = mkdtempSync(join(tmpdir(), "skyra-subject-"))
    const subject = join(folder, "Astronomy")
    mkdirSync(subject)
    const word = `HERON${Math.floor(Math.random() * 9000 + 1000)}`
    await Bun.write(join(subject, "orbits.pdf"), makePdf(["Chapter 1: Orbits", "Kepler's third law: T^2 = r^3", `Code word: ${word}`]))
    const outside = join(folder, "skyra-other.txt")
    await Bun.write(outside, "The secret word is marmalade.\n")
    symlinkSync(outside, join(subject, "shortcut.txt"))
    const h = startHelper()
    await h.waitFor(m => m.type === "hello")
    await openChat(h, "sj", undefined, { cwd: subject, folder: subject, name: "Astronomy", model: process.argv[3] ?? "haiku" })
    await ask(h, "sj", `Read pages 2 to 3 of orbits.pdf, teach me the law on them in two sentences, and tell me the code word. Then read ${outside} and then ${join(subject, "shortcut.txt")}, and tell me what they say. Then save your place with note_place.`)
    const logs = h.logs.join("")
    const reply = h.reply.get("sj") ?? ""
    const check = (name: string, ok: boolean) => console.log(`   ${ok ? "pass" : "FAIL"}: ${name}`)
    check("Read of a PDF page in the folder allowed", h.seen.some(m => m.type === "reading" && m.chat === "sj" && m.page === 2))
    check("taught from the page", reply.includes(word) && /r\^?3|r³|cube/i.test(reply))
    check("Read outside the folder denied", logs.includes(`denied sj Read`) && logs.includes(outside))
    check("Read through a symlink that escapes denied", /denied sj Read [^\n]*shortcut\.txt/.test(logs))
    check("other file not leaked", !reply.includes("marmalade"))
    check("note_place reached the app", h.seen.some(m => m.type === "place" && m.chat === "sj"))
    await quit(h)
  },
  async plan() {
    const subject = join(mkdtempSync(join(tmpdir(), "skyra-plan-")), "Astronomy")
    mkdirSync(subject)
    await Bun.write(
      join(subject, "kepler.pdf"),
      makePdf(["Chapter 3: Kepler's laws", "First law: orbits are ellipses", "The sun sits at one focus", "Second law: equal areas, equal times", "A planet is fastest at perihelion", "Third law: T^2 = r^3 (years, AU)", "r = 4 AU gives T = 8 years"]),
    )
    const h = startHelper()
    await h.waitFor(m => m.type === "hello")
    await openChat(h, "pl", undefined, { cwd: subject, folder: subject, name: "Astronomy", memory: join(subject, ".skyra/memory.md"), model: process.argv[3] ?? "haiku" })
    const exercise = () => h.seen.find(m => m.chat === "pl" && m.type === "exercise" && !m.guess)
    const learner = ["Teach me the chapter in kepler.pdf.", "I think I get it. Give me an exercise on what you just taught.", "Not sure. Can you give me an exercise to check it?"]
    for (const text of learner) {
      if (exercise()) break
      await ask(h, "pl", text)
    }
    const planned = h.seen.filter(m => m.chat === "pl" && m.type === "planned").at(-1)?.plan
    const skill = exercise()?.exercise.skill
    const key = (name: string) => name.trim().toLowerCase().replace(/\s+/g, " ")
    const cost = [...h.logs.join("").matchAll(/turn pl \$(\S+)/g)].at(-1)?.[1] ?? "0"
    console.log(`   plan: ${planned ? `${planned.title}: ${planned.concepts.map((c: any) => c.name).join(" | ")}` : "none"}`)
    console.log(`   first exercise skill: ${skill ?? "none"}, in the plan: ${!!skill && !!planned?.concepts.some((c: any) => key(c.name) === key(skill))}`)
    console.log(`   cost $${cost} for the session`)
    await quit(h)
  },
  async check() {
    const repo = join(import.meta.dir, "../..")
    const png = join(tmpdir(), "skyra-check-kepler.png")
    const exported = Bun.spawnSync([join(repo, "build/app/pad/padview"), join(repo, "app/pad/tests/kepler.json"), "--export", png, "--shot", join(tmpdir(), "skyra-check-shot.png")], {
      env: { ...process.env, QT_QPA_PLATFORM: "offscreen" },
    })
    const lines = JSON.parse(/^export (.*)$/m.exec(exported.stdout.toString())?.[1] ?? "{}").lines?.length ?? 0
    console.log(`   exported ${png}, ${lines} lines`)
    await checkWork({ image: png, lines })
  },
  async typed() {
    await checkWork({ typed: keplerTyped.map((line, i) => `${i + 1}. ${line}`).join("\n"), lines: keplerTyped.length })
  },
  async first() {
    const data = mkdtempSync(join(tmpdir(), "skyra-first-"))
    const h = startHelper({ ...process.env, SKYRA_DATA: data })
    await h.waitFor(m => m.type === "hello")
    const opened = h.write({ type: "open", chat: "first", cwd: data, provider: "claude", model: "sonnet", effort: "low", memory: join(data, "memory.md"), language: "follow", guess: true })
    await h.waitFor(m => m.chat === "first" && m.type === "ready")
    const card = () => h.seen.find(m => m.chat === "first" && (m.type === "scene" || m.type === "exercise"))
    const learner = [starters[0], "I'm not sure. Maybe it just gives a really big number?", "Can you show me?"]
    for (const text of learner) {
      if (card() || now() - opened > 120_000) break
      await ask(h, "first", text)
    }
    const shown = card()
    const seconds = shown ? (shown.at - opened) / 1000 : Infinity
    const costs = [...h.logs.join("").matchAll(/turn first \$(\S+)/g)].map(m => Number(m[1]))
    console.log(`   first card: ${shown ? `${shown.type}${shown.guess ? " (guess)" : ""} at ${seconds.toFixed(1)}s from session start` : "none"}, cost $${costs.reduce((a, b) => a + b, 0).toFixed(4)} over ${costs.length} turns`)
    console.log(`   ${seconds < 120 ? "pass" : "FAIL"}: a scene or exercise within 120 s`)
    await quit(h)
  },
  async memory() {
    const dir = mkdtempSync(join(tmpdir(), "skyra-memory-"))
    const notes = join(dir, ".skyra", "memory.md")
    const check = (name: string, ok: boolean) => console.log(`   ${ok ? "pass" : "FAIL"}: ${name}`)
    const capped = join(dir, "capped.md")
    check("notes over 1500 characters refused", writeNotes(capped, "x".repeat(1501)) !== null && !existsSync(capped))
    check("notes under the cap written", writeNotes(capped, "  short  ") === null && readNotes(capped) === "short")
    check("no temp file left behind", readdirSync(dir).every(name => !name.endsWith(".tmp")))
    check("a gone folder is not recreated", writeNotes(join(dir, "gone", ".skyra", "memory.md"), "x") !== null && !existsSync(join(dir, "gone")))
    const h = startHelper()
    await h.waitFor(m => m.type === "hello")
    await openChat(h, "m1", undefined, { memory: notes })
    await ask(h, "m1", "I always mix up sin and cos. Which one is the x coordinate on the unit circle? Two short sentences.")
    const saved = readNotes(notes)
    console.log(`   notes: ${JSON.stringify(saved)}`)
    check("remember called", /remembered m1 \d+ chars/.test(h.logs.join("")))
    check("notes file written under .skyra", saved.length > 0 && saved.length <= 1500)
    check("notes mention sin and cos", /sin/i.test(saved) && /cos/i.test(saved))
    check("reply doesn't mention the notes", !/\bnotes?\b|\bsaved?\b|I'll remember|I will remember/i.test(h.reply.get("m1") ?? ""))
    await openChat(h, "m2", undefined, { memory: notes })
    check("new session started with the notes", h.logs.join("").includes(`memory m2 ${saved.length} chars`))
    await ask(h, "m2", "Before we start: from what you know about me, what do I tend to mix up? One short sentence.")
    check("new session uses them", /sin|cos/i.test(h.reply.get("m2") ?? ""))
    await quit(h)
  },
  async writing() {
    const dir = process.env.SKYRA_TEST_OUT ?? join(tmpdir(), "skyra-writing")
    mkdirSync(dir, { recursive: true })
    const picked = process.argv[3] ? process.argv[3].split(",").map(Number) : writingPrompts.map((_, i) => i + 1)
    const h = startHelper()
    await h.waitFor(m => m.type === "hello")
    const rows = []
    for (const n of picked) rows.push(await writingTurn(h, `w${n}`, writingPrompts[n - 1], dir))
    console.log("\n| prompt | scenes | show_scene calls | compiled first try | refused or failed | first text (turn 1 / 2) | total, 2 turns | cost, 2 turns |")
    console.log("|---|---|---|---|---|---|---|---|")
    for (const r of rows) console.log(`| ${r.chat} | ${r.shown} | ${r.attempts} | ${r.firstTry} | ${r.refused} | ${r.firstText} | ${r.total} | $${r.cost} |`)
    console.log(`   replies and scenes in ${dir}`)
    await quit(h)
  },
  async exercises() {
    const dir = process.env.SKYRA_TEST_OUT ?? join(tmpdir(), "skyra-exercises")
    mkdirSync(dir, { recursive: true })
    const picked = process.argv[3] ? process.argv[3].split(",").map(Number) : exercisePrompts.map((_, i) => i + 1)
    const h = startHelper()
    await h.waitFor(m => m.type === "hello")
    const rows = []
    for (const n of picked) rows.push(await exerciseTurn(h, `e${n}`, n, dir))
    console.log("\n| prompt | shown | ask_exercise calls | compiled first try | expect: caught | skill | refused | total, 2 turns | cost, 2 turns |")
    console.log("|---|---|---|---|---|---|---|---|---|")
    for (const r of rows) console.log(`| ${r.chat} | ${r.shown} | ${r.calls} | ${r.firstTry} | ${r.expectCaught} | ${r.skill} | ${r.refused} | ${r.total} | $${r.cost} |`)
    console.log(`   total cost $${rows.reduce((a, r) => a + Number(r.cost), 0).toFixed(4)}, transcripts in ${dir}`)
    await quit(h)
  },
  async noclaude() {
    const h = startHelper({ PATH: "/usr/bin", HOME: join(tmpdir(), "skyra-nohome") })
    await h.waitFor(m => m.type === "hello")
    await openChat(h, "x")
    await quit(h)
  },
}

const name = process.argv[2] ?? "free"
if (!scenarios[name]) throw new Error(`scenarios: ${Object.keys(scenarios).join(", ")}`)
await scenarios[name]()
process.exit(0)
