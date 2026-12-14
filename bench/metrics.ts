import { existsSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import type { Entry, Send } from "./lesson.ts"
import type { Scenario } from "./scenarios.ts"

const stall = 20_000
const arabic = /[؀-ۿ]/g
const latin = /[A-Za-z]/g

const median = (xs: number[]) => (xs.length ? [...xs].sort((a, b) => a - b)[Math.floor((xs.length - 1) / 2)] : null)
const p90 = (xs: number[]) => (xs.length ? [...xs].sort((a, b) => a - b)[Math.ceil(xs.length * 0.9) - 1] : null)
const words = (text: string) => text.split(/\s+/).filter(Boolean).length
const count = (text: string, re: RegExp) => (text.match(re) ?? []).length
const outsideMath = (text: string) => text.replaceAll("$$", "$").replace(/\$[^$]*\$/g, " ")
const mathIn = (text: string) => text.replaceAll("$$", "$").match(/\$[^$]+\$/g) ?? []
const confused = /\blost\b|don'?t get|confus|go slower|explain (it )?again|مش فاهم|تهت|مش واضح|اشرح(لي)? تاني/i
const isArabic = (text: string) => count(outsideMath(text), arabic) > count(outsideMath(text), latin)

export function readLesson(dir: string) {
  const lesson = JSON.parse(readFileSync(join(dir, "lesson.json"), "utf8"))
  const events = readFileSync(join(dir, "events.jsonl"), "utf8").trim().split("\n").filter(Boolean).map(l => JSON.parse(l))
  const logs = readFileSync(join(dir, "helper.log"), "utf8").split("\n").filter(Boolean).map(l => ({ at: Number(l.slice(0, l.indexOf(" "))), line: l.slice(l.indexOf(" ") + 1) }))
  return { lesson, events, logs }
}

function apiCalls(dir: string, session: string) {
  const file = join(dir, "data/providers/api/sessions", `${session}.json`)
  if (!existsSync(file)) return null
  const messages: any[] = JSON.parse(readFileSync(file, "utf8")).messages ?? []
  const names = new Map<string, string>()
  const calls: Record<string, number> = {}
  const errors: Record<string, number> = {}
  for (const m of messages) {
    for (const c of m.tool_calls ?? []) {
      names.set(c.id, c.function.name)
      calls[c.function.name] = (calls[c.function.name] ?? 0) + 1
    }
    if (m.role === "tool" && String(m.content).startsWith("Error:")) {
      const name = names.get(m.tool_call_id) ?? "?"
      errors[name] = (errors[name] ?? 0) + 1
    }
  }
  return { calls, errors }
}

export function measure(dir: string, s: Scenario) {
  const { lesson, events, logs } = readLesson(dir)
  const chat: string = lesson.chat
  const sends: Send[] = lesson.sends
  const transcript: Entry[] = lesson.transcript
  const mine = logs.filter(l => l.line.includes(chat))
  const inTurn = (turn: number) => transcript.filter(e => e.turn === turn)
  const said = (turn: number) => inTurn(turn).filter(e => e.role === "agent").map(e => e.text).join("\n\n")

  const costs = mine.map(l => /\bturn \S+ \$(\S+) (\d+)ms in (\d+) (?:cached (\d+)|cache read (\d+) write (\d+)) out (\d+)/.exec(l.line)).filter(Boolean) as RegExpExecArray[]
  const spent = costs.map(m => Number(m[1]) || 0)
  const cumulative = lesson.provider === "claude"
  const usd = spent.reduce((sum, c, i) => sum + (cumulative && i && c >= spent[i - 1] ? c - spent[i - 1] : c), 0)
  const learnerTurns = sends.filter(x => x.kind !== "result").length

  const turns = sends.map(x => {
    const seen = events.slice(x.from, x.to).filter(e => e.chat === chat)
    const firstText = seen.find(e => e.type === "text")
    const firstVisual = seen.find(e => e.type === "scene" || e.type === "exercise")
    const done = seen.find(e => e.type === "done")
    const times = [x.at, ...seen.map(e => e.at), ...mine.filter(l => l.at >= x.at && (!done || l.at <= done.at)).map(l => l.at)].sort((a, b) => a - b)
    const gaps = times.slice(1).map((t, i) => t - times[i])
    return { turn: x.turn, kind: x.kind, firstText: firstText ? firstText.at - x.at : null, firstVisual: firstVisual ? firstVisual.at - x.at : null, ms: done ? done.at - x.at : null, longestGap: Math.max(0, ...gaps), stalls: gaps.filter(g => g > stall).length, words: words(said(x.turn)) }
  })
  const num = (xs: (number | null)[]) => xs.filter((x): x is number => x !== null)

  const refusals = mine.filter(l => /(exercise|scene) refused/.test(l.line)).map(l => ({ at: l.at, kind: /exercise refused/.test(l.line) ? "exercise" : "scene" }))
  const firstTry = { exercise: 0, scene: 0 }
  let retried = 0
  let broken = 0
  for (const x of sends) {
    const seen = events.slice(x.from, x.to).filter(e => e.chat === chat)
    const end = seen.at(-1)?.at ?? x.at
    for (const kind of ["exercise", "scene"] as const) {
      const shown = seen.filter(e => e.type === kind)
      const failed = refusals.filter(r => r.kind === kind && r.at >= x.at && r.at <= end)
      let since = x.at
      for (const e of shown) {
        if (!failed.some(r => r.at >= since && r.at <= e.at)) firstTry[kind]++
        since = e.at
      }
      retried += failed.filter(r => shown.some(e => e.at >= r.at)).length
      if (failed.some(r => !shown.some(e => e.at >= r.at))) broken++
    }
  }
  const resent = mine.filter(l => /turn over/.test(l.line)).map(l => l.line.split(" ").pop())
  const cards = transcript.filter(e => e.role === "exercise")
  const scenes = transcript.filter(e => e.role === "scene")
  const pictured = (turn: number) => inTurn(turn).some(e => e.role === "scene" || (e.role === "exercise" && e.pose.scene))
  const stuckSends = sends.filter(x => (x.kind === "result" ? /"result":"out_of_tries"/.test(x.text) : confused.test(x.text)))
  const wrongGuesses = sends.filter(x => x.kind === "result" && /"matches_your_answer":false/.test(x.text))
  const textAfterCard = sends.filter(x => {
    const entries = inTurn(x.turn)
    const card = entries.findIndex(e => e.role === "exercise")
    return card >= 0 && entries.slice(card + 1).some(e => e.role === "agent")
  }).length
  const cardAfterCard = sends.filter(x => {
    if (x.kind !== "result") return false
    const entries = inTurn(x.turn)
    const card = entries.findIndex(e => e.role === "exercise")
    return card >= 0 && words(entries.slice(0, card).filter(e => e.role === "agent").map(e => e.text).join(" ")) < 15
  }).length
  const firstCard = cards[0]
  const before = firstCard ? transcript.filter(e => e.role === "agent" && transcript.indexOf(e) < transcript.indexOf(firstCard)) : []

  const check = transcript.find(e => e.role === "check")
  const marked = check ? transcript.find(e => e.role === "pad" && e.turn === check.turn) : null
  const pad = check ? { expected: check.expected, marked: marked ? marked.wrong : "none", right: marked?.wrong === check.expected, ms: marked ? marked.at - sends.find(x => x.turn === check.turn)!.at : null } : null

  const reading = transcript.filter(e => e.role === "reading").flatMap(e => Array.from({ length: (e.last ?? e.page) - e.page + 1 }, (_, i) => e.page + i))
  const agentTexts: string[] = transcript.filter(e => e.role === "agent").map(e => e.text)
  const teacherText = agentTexts.join("\n\n")
  const plainText = agentTexts.map(outsideMath).join("\n\n")
  const cited = [...teacherText.matchAll(/(?:pages?|pp?\.|صفحة|ص)\s*(\d+)/gi)].map(m => Number(m[1]))
  const book = s.book ? { pages: [...new Set(reading)].sort((a, b) => a - b), rightPage: reading.some(p => s.book!.pages.includes(p)), firstReadTurn: transcript.find(e => e.role === "reading")?.turn ?? null, cited: [...new Set(cited)], citedRight: cited.some(p => s.book!.pages.includes(p)) } : null

  let arabicReport = null
  if (s.language === "ar") {
    const asked = sends.find(x => /بالعربي/.test(x.text))
    const switched = transcript.find(e => e.role === "language" && e.language === "ar")
    const after = sends.filter(x => asked && x.turn > asked.turn).map(x => said(x.turn)).filter(Boolean)
    const beforeSwitch = sends.filter(x => !asked || x.turn < asked.turn).map(x => said(x.turn)).filter(Boolean)
    const math = agentTexts.flatMap(mathIn)
    arabicReport = {
      askedTurn: asked?.turn ?? null,
      switchedTurn: switched?.turn ?? null,
      arabicTurnsBefore: `${beforeSwitch.filter(isArabic).length}/${beforeSwitch.length}`,
      arabicTurnsAfter: `${after.filter(isArabic).length}/${after.length}`,
      arabicShareAfter: after.length ? after.filter(isArabic).length / after.length : null,
      arabicInText: count(teacherText, /\\text\{[^}]*[؀-ۿ]/g),
      arabicDigits: count(teacherText, /[٠-٩۰-۹]/g),
      arabicInMath: math.filter(m => /[\u0600-\u06ff]/.test(m)).length,
    }
  }

  const interrupts = transcript
    .filter(e => e.role === "learner" && (e.side || e.steer))
    .map(e => {
      const send = sends.find(x => x.turn === e.turn)!
      const after = inTurn(e.turn).slice(inTurn(e.turn).indexOf(e) + 1)
      const reply = after.filter(x => x.role === "agent").map(x => x.text).join(" ")
      return { turn: e.turn, kind: e.steer ? "steer" : e.side, text: e.text, replyWords: words(reply), replyCard: after.some(x => x.role === "exercise"), ...(e.steer ? { steerMs: send.steer!.taken! - send.steer!.at! } : {}) }
    })
  const missedSteers = sends.filter(x => x.steer?.missed).map(x => ({ turn: x.turn, text: x.steer!.text, sent: x.steer!.at !== undefined }))

  const planned = transcript.filter(e => e.role === "plan")
  const metrics = {
    scenario: s.id,
    teacher: lesson.teacher,
    provider: lesson.provider,
    effort: lesson.effort ?? null,
    cost: { usd, estimate: lesson.provider !== "api", missing: costs.some(m => m[1] === "?") || (!costs.length && sends.length > 0), perLearnerTurn: learnerTurns ? usd / learnerTurns : null, input: costs.reduce((a, m) => a + Number(m[3]) + Number(m[5] ?? 0) + Number(m[6] ?? 0), 0), cached: costs.reduce((a, m) => a + Number(m[4] ?? m[5] ?? 0), 0), output: costs.reduce((a, m) => a + Number(m[7]), 0), sends: sends.length, learnerTurns },
    speed: {
      firstText: median(num(turns.map(t => t.firstText))),
      firstVisual: median(num(turns.map(t => t.firstVisual))),
      turn: median(num(turns.map(t => t.ms))),
      turnP90: p90(num(turns.map(t => t.ms))),
      longestTurn: Math.max(0, ...num(turns.map(t => t.ms))),
      longestGap: Math.max(0, ...turns.map(t => t.longestGap)),
      stalls: turns.reduce((a, t) => a + t.stalls, 0),
      lessonMs: sends.length ? turns.reduce((a, t) => a + (t.ms ?? 0), 0) : 0,
    },
    tools: {
      cards: cards.length,
      guessCards: cards.filter(e => e.pose.guess).length,
      kinds: cards.map(e => e.pose.exercise.kind),
      scenes: scenes.length,
      cardsFirstTry: firstTry.exercise,
      scenesFirstTry: firstTry.scene,
      cardRefusals: refusals.filter(r => r.kind === "exercise").length,
      sceneRefusals: refusals.filter(r => r.kind === "scene").length,
      retried,
      broken,
      resent: resent.length,
      resentTools: resent,
      textAfterCard,
      api: apiCalls(dir, lesson.session),
    },
    pad,
    teaching: {
      words: words(teacherText),
      wordsPerTurn: turns.filter(t => t.words).length ? Math.round(words(teacherText) / turns.filter(t => t.words).length) : 0,
      longestTurnWords: Math.max(0, ...turns.map(t => t.words)),
      questionsPerTurn: sends.length ? count(teacherText, /[?؟]/g) / sends.length : 0,
      cardsPerTurn: sends.length ? cards.length / sends.length : 0,
      firstCardTurn: firstCard?.turn ?? null,
      guessFirst: !!firstCard?.pose.guess && firstCard.turn === 1,
      wordsBeforeFirstCard: words(before.map(e => e.text).join(" ")),
      cardAfterCard,
    },
    unprompted: {
      picture: s.picture,
      scenes: scenes.length,
      firstSceneTurn: scenes[0]?.turn ?? null,
      pictureHit: s.picture === true ? scenes.length > 0 : null,
      stuck: stuckSends.length,
      stuckShown: stuckSends.filter(x => pictured(x.turn)).length,
      wrongGuesses: wrongGuesses.length,
      wrongGuessesShown: wrongGuesses.filter(x => pictured(x.turn)).length,
      unneededScenes: s.picture === false ? scenes.length : null,
      plans: planned.length,
      firstPlanTurn: planned[0]?.turn ?? null,
      concepts: planned.at(-1)?.plan.concepts.filter((c: any) => !c.dropped).length ?? 0,
      nextLesson: transcript.some(e => e.role === "next"),
      remembered: mine.filter(l => /remembered/.test(l.line)).length,
      notes: existsSync(join(dir, "data/memory.md")) ? readFileSync(join(dir, "data/memory.md"), "utf8").trim().length : 0,
      places: transcript.filter(e => e.role === "place").length,
      pagesRead: reading.length,
      padMarked: pad ? pad.marked !== "none" : null,
    },
    interrupts,
    missedSteers,
    notation: { displayMath: agentTexts.reduce((a, t) => a + count(t, /\$\$/g) / 2, 0), latexOutsideMath: count(plainText, /\\(?:frac|sum|Sigma|times|cdot|Omega|text|sqrt|Delta|varepsilon|epsilon|int|mathrm)\b/g) },
    arabic: arabicReport,
    book,
    errors: transcript.filter(e => e.role === "error").map(e => `${e.kind}: ${String(e.message).slice(0, 200)}`),
    turns,
  }
  writeFileSync(join(dir, "metrics.json"), JSON.stringify(metrics, null, 1))
  return metrics
}
