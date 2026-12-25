import { mkdirSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import * as A from "../app/answers.mjs"
import { languageOf, mathNotation } from "../app/lesson.mjs"
import { gateway, type Scenario, type Teacher } from "./scenarios.ts"

const helperMain = join(import.meta.dir, "../helper/src/main.ts")
const turnLimit = 300_000
const steerDelay = 500

export type Entry = { role: string; turn: number; at: number; [key: string]: any }
export type Send = { turn: number; kind: string; text: string; side?: string; at: number; from: number; logFrom: number; to: number; logTo: number; steer?: { text: string; at?: number; taken?: number; missed?: boolean } }

const appEfforts = ["none", "minimal", "low", "medium", "high", "xhigh", "max"]

function skyraEffort(model: { efforts?: string[]; defaultEffort?: string | null } = {}) {
  const levels = model.efforts ?? []
  const distance = (level: string) => Math.abs(appEfforts.indexOf(level) - appEfforts.indexOf(model.defaultEffort || "low"))
  return levels.reduce((best, level) => (distance(level) < distance(best) ? level : best), levels[0] ?? "")
}

const key = (name: string) => name.trim().toLowerCase().replace(/\s+/g, " ")

function helperEnv(data: string) {
  const env: Record<string, string> = {}
  for (const [k, v] of Object.entries(process.env)) if (v !== undefined && !/^CLAUDECODE$|^CLAUDE_CODE_|^CLAUDE_PID$|^CLAUDE_EFFORT$|^CLAUDE_AGENT_SDK/.test(k)) env[k] = v
  env.SKYRA_DATA = data
  return env
}

function startHelper(env: Record<string, string>) {
  const proc = Bun.spawn([process.execPath, helperMain], { stdin: "pipe", stdout: "pipe", stderr: "pipe", env })
  const t0 = performance.now()
  const now = () => Math.round(performance.now() - t0)
  const events: any[] = []
  const logs: { at: number; line: string }[] = []
  let waiting: (() => void)[] = []
  const bump = () => {
    const woken = waiting
    waiting = []
    for (const wake of woken) wake()
  }
  const lines = async (stream: ReadableStream<Uint8Array>, take: (line: string) => void) => {
    const decoder = new TextDecoder()
    let buffer = ""
    for await (const chunk of stream) {
      buffer += decoder.decode(chunk, { stream: true })
      let nl
      while ((nl = buffer.indexOf("\n")) >= 0) {
        take(buffer.slice(0, nl))
        buffer = buffer.slice(nl + 1)
      }
    }
  }
  lines(proc.stdout, line => {
    if (!line.trim()) return
    events.push({ at: now(), ...JSON.parse(line) })
    bump()
  })
  lines(proc.stderr, line => {
    logs.push({ at: now(), line })
    bump()
  })
  return {
    proc,
    events,
    logs,
    now,
    write(msg: object) {
      proc.stdin.write(JSON.stringify(msg) + "\n")
      proc.stdin.flush()
    },
    changed(ms: number) {
      return new Promise<void>(resolve => {
        waiting.push(resolve)
        setTimeout(resolve, ms)
      })
    },
  }
}

function rightTry(ex: any) {
  if (ex.kind === "quiz") return ex.options[ex.correct ?? 0].text
  if (ex.kind === "numeric") return String(ex.answers[0])
  return A.solution(ex)
}

const distinct = (xs: any[]) => [...new Map(xs.map(x => [JSON.stringify(x), x])).values()]

const swapped = (xs: any[], nth: number) => {
  const i = nth % (xs.length - 1)
  return xs.map((x, k) => (k === i ? xs[i + 1] : k === i + 1 ? xs[i] : x))
}

function wrongTry(ex: any, scene: any, nth = 0) {
  const right = A.solution(ex)
  switch (ex.kind) {
    case "quiz": {
      const wrong = ex.options.filter((_: any, i: number) => i !== ex.correct).sort((a: any, b: any) => Number(!!b.why) - Number(!!a.why))
      return wrong[nth % wrong.length]?.text ?? ex.options[0].text
    }
    case "numeric": {
      const named = (ex.wrong ?? []).filter((w: any) => w.value !== undefined)
      return String(named[nth]?.value ?? Number(ex.answers[0]) * 2 + 1 + nth)
    }
    case "match":
    case "sort":
    case "order":
    case "place":
      return right.length > 1 ? swapped(right, nth) : right
    case "build": {
      const odd = ex.bank.find((t: any) => !right.includes(t.id))
      return odd ? [odd.id, ...right.slice(1)] : [...right].reverse()
    }
    case "table":
      return right.map((v: string, i: number) => (i === 0 ? String(Number(v) + 1) : v))
    case "mark": {
      const units = A.markUnits(ex).map((u: any) => u.unit)
      const extra = ex.misses?.[0]?.units?.[0] ?? units.find((u: number) => !ex.right.includes(u))
      return ex.by === "line" ? [extra] : [...ex.right.slice(0, -1), extra].sort((a: number, b: number) => a - b)
    }
    case "hotspot":
      return [scene.space.xDomain[0] + 0.1, scene.space.yDomain[0] + 0.1]
    case "worked":
      return ex.steps.map((step: any) => (step.options ? [(step.correct + 1) % step.options.length, step.correct] : [0]))
    case "reach": {
      const miss = ex.misses?.[nth % ex.misses.length]
      if (miss) return { ...right, ...A.reachPoint(miss.when) }
      const [name, goal] = Object.entries<any>(ex.goal)[0]!
      return { ...right, [name]: typeof goal === "boolean" ? !goal : Array.isArray(goal) ? goal[1] + 1 : goal + 1 }
    }
  }
  return right
}

const placing = (ex: any) => !["quiz", "numeric"].includes(ex.kind)

function isRight(ex: any, given: any) {
  if (placing(ex)) return A.placedRight(ex, given)
  return ex.kind === "quiz" ? given === ex.options[ex.correct].text : A.checkNumber(given, ex).verdict === "right"
}

function believed(ex: any, s: Scenario) {
  if (s.policy !== "misconception" || ex.kind !== "quiz") return null
  return ex.options.find((o: any) => s.misconception!.options.test(o.text))?.text ?? null
}

function guessPick(ex: any, s: Scenario, n: number) {
  const wrong = ex.correct === undefined ? ex.options[ex.options.length - 1].text : wrongTry(ex, null)
  if (s.policy === "fast") return rightTry(ex)
  if (s.policy === "struggling") return wrong
  return believed(ex, s) ?? (n % 2 ? wrong : rightTry(ex))
}

function tries(ex: any, scene: any, s: Scenario, n: number, believes: boolean) {
  const allowed = ex.kind === "quiz" ? Math.min(2, ex.options.length - 1) : 3
  const right = rightTry(ex)
  const wrong = (nth: number) => wrongTry(ex, scene, nth)
  const real = (given: any) => !isRight(ex, given)
  const belief = believed(ex, s)
  if (s.policy === "fast") return { tries: [right], outcome: "right" }
  if ((believes && belief !== null) || (s.policy === "struggling" ? n % 2 === 1 : n % 4 === 2)) {
    const misses = distinct([belief, ...Array.from({ length: allowed + 2 }, (_, i) => wrong(i))].filter(g => g !== null && real(g)))
    if (misses.length) return { tries: Array.from({ length: allowed }, (_, i) => misses[Math.min(i, misses.length - 1)]), outcome: "out_of_tries" }
  }
  const first = s.policy === "struggling" ? wrong(0) : belief ?? (n % 3 === 1 ? wrong(0) : null)
  return first !== null && real(first) ? { tries: [first, right], outcome: "right" } : { tries: [right], outcome: "right" }
}

export async function runLesson(s: Scenario, t: Teacher, dir: string, apiKey: string | null) {
  const data = join(dir, "data")
  mkdirSync(join(data, "chats"), { recursive: true })
  const apiFile = join(data, "api.json")
  if (t.provider === "api") writeFileSync(apiFile, JSON.stringify({ preset: "vercel", baseUrl: gateway, key: apiKey }), { mode: 0o600 })
  const h = startHelper(helperEnv(data))
  const chat = crypto.randomUUID()
  const cwd = s.book?.folder ?? join(data, "free")
  mkdirSync(cwd, { recursive: true })
  const first = s.lines[0] as string
  let language = languageOf(s.teaching ?? "follow", first, "en")
  const subject = s.book ? { name: s.book.name } : null
  let notation = mathNotation(language, subject)
  const transcript: Entry[] = []
  const sends: Send[] = []
  const stars = new Set<string>()
  let plan: any = null
  let page = 0
  let topic = ""
  let session = ""
  let turnNo = 0
  let text = ""

  const add = (role: string, fields: object = {}) => transcript.push({ role, turn: turnNo, at: h.now(), ...fields })
  const flush = () => {
    if (text.trim()) add("agent", { text: text.trim() })
    text = ""
  }
  const consume = (m: any) => {
    if (m.type === "text") return void (text += m.delta)
    if (["scene", "exercise", "pad", "planned", "next", "done", "error", "steered"].includes(m.type)) flush()
    if (m.type === "scene") add("scene", { scene: m.scene, title: m.title ?? "" })
    else if (m.type === "exercise") {
      const { type, chat: _, at, ...pose } = m
      add("exercise", { pose, progress: {} })
    } else if (m.type === "pad") add("pad", { wrong: m.wrong })
    else if (m.type === "planned") {
      plan = { ...m.plan, concepts: m.plan.concepts.map((c: any) => (stars.has(key(c.name)) ? { ...c, earned: true } : c)) }
      add("plan", { plan: m.plan })
    } else if (m.type === "next") add("next", { title: m.title })
    else if (m.type === "reading") add("reading", { page: m.page, last: m.last ?? m.page })
    else if (m.type === "place") {
      page = m.page ?? page
      topic = m.topic
      add("place", { page: m.page ?? null, topic: m.topic })
    } else if (m.type === "language") {
      language = m.language
      notation = mathNotation(language, subject)
      add("language", { language })
    } else if (m.type === "error") add("error", { kind: m.kind, message: m.message })
    else if (m.type === "done") session = m.session || session
  }

  async function turn(kind: string, msg: object, shown: string, extra: { side?: string; steer?: string } = {}, said?: [string, object]) {
    turnNo++
    if (said) add(...said)
    const send: Send = { turn: turnNo, kind, text: shown, ...(extra.side ? { side: extra.side } : {}), at: h.now(), from: h.events.length, logFrom: h.logs.length, to: 0, logTo: 0 }
    if (extra.steer) send.steer = { text: extra.steer }
    sends.push(send)
    h.write({ ...msg, chat, language, notation })
    let i = send.from
    let posed: Entry | null = null
    let steerAt = 0
    let stopped = false
    let deadline = h.now() + turnLimit
    for (;;) {
      while (i < h.events.length) {
        const m = h.events[i++]
        if (m.chat !== chat) continue
        consume(m)
        if (m.type === "exercise") posed = transcript[transcript.length - 1]
        if (m.type === "text" && send.steer && !steerAt) steerAt = h.now() + steerDelay
        if (m.type === "steered") {
          send.steer!.taken = h.now()
          add("learner", { text: send.steer!.text, steer: true })
        }
        if (m.type === "done") {
          if (send.steer && !send.steer.taken) send.steer.missed = true
          send.to = i
          send.logTo = h.logs.length
          return stopped ? null : posed
        }
      }
      if (steerAt && h.now() >= steerAt && send.steer && send.steer.at === undefined) {
        send.steer.at = h.now()
        h.write({ type: "steer", chat, id: crypto.randomUUID(), text: send.steer.text })
      }
      if (h.now() > deadline && stopped) {
        send.to = i
        send.logTo = h.logs.length
        return null
      }
      if (h.now() > deadline) {
        add("error", { kind: "bench", message: "no done after 300 s, stopped" })
        h.write({ type: "stop", chat })
        stopped = true
        deadline = h.now() + 60_000
      }
      await h.changed(steerAt ? Math.max(50, steerAt - h.now()) : 1000)
    }
  }

  let cards = 0
  let believes = s.policy === "misconception"
  function answerWorked(posed: Entry) {
    const ex = posed.pose.exercise
    if (A.isExample(ex)) {
      posed.progress = { tries: [], outcome: "read" }
      return { skill: ex.skill, result: "read", worked: "example" }
    }
    const given = s.policy === "struggling" ? wrongTry(ex, null) : A.solution(ex)
    const outcome = A.wrongPicks(ex, given) ? "with_misses" : "right"
    posed.progress = { tries: [given], outcome }
    return { skill: ex.skill, result: outcome, answers: [A.describePlacement(ex, given)], hints_seen: 0, worked: "blanks" }
  }

  function answer(posed: Entry) {
    const { exercise: ex, scene, guess, probe } = posed.pose
    const n = cards++
    if (ex.kind === "worked") return answerWorked(posed)
    if (guess) {
      const pick = guessPick(ex, s, n)
      posed.progress = { outcome: "picked", tries: [pick] }
      return { guess: pick, ...(ex.correct !== undefined ? { matches_your_answer: isRight(ex, pick) } : {}) }
    }
    const { tries: given, outcome } = tries(ex, scene, s, n, believes)
    if (outcome === "out_of_tries" && believed(ex, s) !== null) believes = false
    const concept = plan?.concepts.find((c: any) => !c.dropped && key(c.name) === key(ex.skill ?? ""))
    const star = !probe && outcome === "right" && !stars.has(key(ex.skill ?? ""))
    if (star) stars.add(key(ex.skill ?? ""))
    posed.progress = { tries: given, outcome, ...(star ? { star } : {}) }
    let complete = false
    if (star && concept) {
      concept.earned = true
      complete = plan.concepts.every((c: any) => c.dropped || c.earned)
      h.write({ type: "plan", chat, plan })
    }
    return {
      skill: ex.skill,
      result: outcome,
      answers: placing(ex) ? given.map((v: any) => A.describePlacement(ex, v, scene)) : given,
      hints_seen: 0,
      ...(probe ? { probe } : outcome === "right" ? { new_star: star } : {}),
      ...(complete ? { plan_complete: true } : {}),
    }
  }

  const started = new Date().toISOString()
  let effort = ""
  try {
    const models = await waitFor(h, m => m.type === "models" && m.provider === t.provider, 90_000)
    effort = t.effort ?? skyraEffort(models.models.find((m: any) => m.id === t.model))
    h.write({
      type: "open",
      chat,
      cwd,
      guess: true,
      provider: t.provider,
      model: t.model,
      ...(effort ? { effort } : {}),
      ...(s.book ? { folder: s.book.folder, name: s.book.name, field: s.book.field } : {}),
      memory: join(data, "memory.md"),
      language,
      notation,
    })
    const ready = await waitFor(h, m => m.chat === chat && (m.type === "ready" || m.type === "error"), 120_000)
    if (ready.type === "error") throw new Error(`open failed: ${ready.kind} ${ready.message}`)
    session = ready.session
    let next = 0
    let carry: string | null = null
    let posed: Entry | null = null
    for (let n = 0; n < s.lines.length * 2 + 4; n++) {
      if (posed) {
        const body = answer(posed)
        posed = await turn("result", { type: "send", text: `<exercise_result>${JSON.stringify(body)}</exercise_result>` }, JSON.stringify(body))
        continue
      }
      if (carry !== null) {
        posed = await turn("say", { type: "send", text: carry }, carry, {}, ["learner", { text: carry }])
        carry = null
        continue
      }
      if (next >= s.lines.length) break
      const line = s.lines[next++]
      if (typeof line === "string") posed = await turn("say", { type: "send", text: line }, line, {}, ["learner", { text: line }])
      else if ("pad" in line) {
        const typed = line.pad.map((l, i) => `${i + 1}. ${l}`).join("\n")
        posed = await turn("pad", { type: "check_pad", text: "", typed, lines: line.pad.length }, typed, {}, ["check", { text: "", lines: line.pad.length, typed, expected: line.wrong }])
      } else {
        posed = await turn("say", { type: "send", text: line.text }, line.text, line, ["learner", { text: line.text, ...(line.side ? { side: line.side } : {}) }])
        const steer = sends[sends.length - 1].steer
        if (steer?.missed) carry = steer.text
      }
    }
  } finally {
    h.write({ type: "close", chat })
    await Bun.sleep(300)
    h.proc.stdin.end()
    await Promise.race([h.proc.exited, Bun.sleep(5000)])
    h.proc.kill()
    rmSync(apiFile, { force: true })
  }

  const now = new Date().toISOString()
  const subjectId = "s1"
  if (s.book) writeFileSync(join(data, "subjects.json"), JSON.stringify({ subjects: [{ id: subjectId, name: s.book.name, folder: s.book.folder, created: started, field: s.book.field }] }, null, 1))
  const shown = new Set(["learner", "agent", "scene", "exercise", "check", "pad", "next"])
  const messages = transcript.filter(e => shown.has(e.role) || (e.role === "plan" && e === transcript.find(x => x.role === "plan"))).map(({ turn, at, expected, side, steer, ...m }) => m)
  writeFileSync(
    join(data, "chats", `${chat}.json`),
    JSON.stringify({ id: chat, provider: t.provider, model: t.model, effort, title: `${s.id} · ${t.id}`, named: true, session, sessions: { [t.provider]: session }, cwd, subject: s.book ? subjectId : "", page, topic, created: started, updated: now, language, ...(plan ? { plan } : {}), messages }, null, 1),
  )
  writeFileSync(join(dir, "events.jsonl"), h.events.map(e => JSON.stringify(e)).join("\n") + "\n")
  writeFileSync(join(dir, "helper.log"), h.logs.map(l => `${l.at} ${l.line}`).join("\n") + "\n")
  writeFileSync(join(dir, "lesson.json"), JSON.stringify({ scenario: s.id, teacher: t.id, provider: t.provider, model: t.model, effort, chat, session, started, ended: now, language, sends, transcript }, null, 1))
}

async function waitFor(h: ReturnType<typeof startHelper>, test: (m: any) => boolean, timeout = 60_000) {
  const end = h.now() + timeout
  for (let i = 0; h.now() < end; ) {
    while (i < h.events.length) if (test(h.events[i++])) return h.events[i - 1]
    await h.changed(1000)
  }
  throw new Error("helper did not answer in time")
}
