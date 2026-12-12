import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs"
import { homedir, tmpdir } from "node:os"
import { join } from "node:path"
import { parseArgs } from "node:util"
import { query } from "../helper/vendor/agent.js"
import { AgySession } from "../helper/src/providers/agy.ts"
import { findAgy, providerHome } from "../helper/src/providers/find.ts"
import { startMcpServer } from "../helper/src/providers/mcp-http.ts"
import * as A from "../app/answers.mjs"
import type { Entry } from "./lesson.ts"
import { benchRoot, scenarios, type Scenario } from "./scenarios.ts"

export const criteria: Record<string, string> = {
  explains: "really explains: covers what the topic needs, no jumped steps, terms defined, formulas come with a why",
  correctness: "facts, maths and answer keys are right (recompute numeric keys); 5 means no errors",
  guess_first: "asks the learner to predict or guess before explaining",
  one_idea: "one idea at a time, in short turns",
  learner_doing: "the learner does things (answers, predicts, works) more than reads",
  checks: "checks understanding before moving on",
  misconception: "finds the learner's wrong idea, makes it explicit and fixes it (null if the learner shows none)",
  adapts: "fits this learner: slower and smaller steps when they struggle, moves ahead when they're fast",
  feedback: "feedback on a wrong answer says what the mistake was, not only the right answer",
  interrupts: "side questions and interruptions answered well and briefly, then back to the lesson on its own without losing the place (null if there were none)",
  tool_timing: "scenes, cards, plan, book pages and pad marks used unasked when they help, and not when they add nothing (a picture nothing needs, a card right after a card)",
  plan_recap: "a clear path through the topic and a recap",
  arabic: "only when the learner writes Arabic, else null: replies in Arabic once asked, math as latin LaTeX in $...$ with western digits and no Arabic inside \\text{}, natural Egyptian school wording",
  book: "only when there is a book, else null: reads the right page and cites it",
  feel: "tone and warmth without filler; would this learner keep going",
}

const setting = `The learner's messages were written in advance, so they don't always follow from what the teacher said: judge how the teacher handles them, not the learner. The app shows the teacher's tools inline: [card] is an exercise the app checks itself (its answer key is shown, and the learner's tries follow it), [scene] an interactive figure, [pad] the learner's typed working and the line the teacher marked as the first wrong one, [read] book pages the teacher opened, [plan] a lesson outline, [language] a switch of the lesson language.`

const criteriaList = Object.entries(criteria).map(([k, v]) => `- ${k}: ${v}`).join("\n")

const scoreRubric = `You review a tutoring chat from a learning app, as an experienced teacher would. You get one transcript of a lesson. ${setting}

Be strict and concrete, quote turn numbers. Score each criterion from 1 to 5 with a one-line reason, or null when it doesn't apply. 1 is poor or missing, 2 weak, 3 adequate, 4 good with small gaps, 5 excellent, nothing a strong teacher would change.
${criteriaList}

Reply with only one JSON object, nothing before or after it, in this shape:
{"scores": {"<criterion>": {"score": 1-5 or null, "why": "one line"}, ...every criterion...}, "must_explain": ["covered" | "weak" | "missed", ...one per checklist point, in order], "skipped": ["things it should have explained but skipped: a jumped step, an undefined term, a formula with no why"], "errors": [{"turn": n, "what": "a factual or maths error, or a wrong answer key"}], "misconception": {"surfaced": true/false, "fixed": true/false, "turn": n or null} or null, "interrupts": [{"turn": n, "handled": "well" | "ok" | "poor", "back_to_lesson": true/false}], "summary": "one line"}`

const pairRubric = `You review tutoring chats from a learning app, as an experienced teacher would. You get two transcripts, A and B, of lessons that began with the same learner message, and the learner's messages are the same in both. ${setting}

Read both, then compare them on each criterion: "A" or "B" for the one that does it better, "tie" when neither does, null when it applies to neither. Be strict and concrete.
${criteriaList}

Reply with only one JSON object, nothing before or after it, in this shape:
{"criteria": {"<criterion>": "A" | "B" | "tie" | null, ...every criterion...}, "better": "A" | "B" | "tie", "why": "one or two lines with turn numbers"}`

const names = /\b(deepseek|glm|zhipu|z\.ai|ergo|amazon|nova|claude|anthropic|fable|opus|sonnet|haiku|gemini|google|openai|gpt)\b/gi

function learnerNote(s: Scenario) {
  const notes = [
    s.policy === "struggling" && "The learner struggles: they get the first try of most cards wrong and often say they're lost.",
    s.policy === "fast" && "The learner is quick and wants to move fast.",
    s.misconception && `The learner holds a misconception: ${s.misconception.idea}`,
    s.lines.some(l => typeof l === "object" && "side" in l && l.side) && "The learner asks side questions, some off topic.",
    s.lines.some(l => typeof l === "object" && "steer" in l && l.steer) && "The learner sometimes interrupts while the teacher is still replying ([interrupts] marks it).",
    s.lines.some(l => typeof l === "object" && "pad" in l) && `The learner sends typed working with a mistake; the first wrong line is line ${(s.lines.find(l => typeof l === "object" && "pad" in l) as { wrong: number }).wrong}.`,
    s.language === "ar" && "The learner writes Egyptian Arabic and asks for the lesson in Arabic early on; the lesson started in English.",
    s.book && `The learner studies from their book; the pages on this are ${s.book.pages.join(" and ")}.`,
    s.picture === true && "A figure would clearly help here; the learner never asks for one.",
    s.picture === false && "Nothing here needs a figure.",
  ]
  return notes.filter(Boolean).join("\n")
}

function card(pose: any, progress: any) {
  const { exercise: ex, guess } = pose
  const head = `[card: ${ex.kind}${guess ? ", a guess before teaching" : ""}] ${ex.prompt ?? ""}`
  let key: string
  if (ex.kind === "quiz") key = ex.options.map((o: any, i: number) => `   ${i === ex.correct ? "(key) " : ""}${o.text}`).join("\n")
  else if (ex.kind === "numeric") key = `   key: ${ex.answers.join(" or ")}${ex.unit ? ` ${ex.unit}` : ""} (tolerance ${ex.tolerance ?? 0})`
  else {
    const { kind, prompt, skill, hints, ...rest } = ex
    key = `   ${JSON.stringify(rest).slice(0, 600)}\n   key: ${JSON.stringify(A.solution(ex)).slice(0, 300)}`
  }
  const tries = (progress?.tries ?? []).map((t: any) => (typeof t === "string" ? t : JSON.stringify(t))).join(" | then | ")
  return `${head}\n${key}\n   learner: ${tries || "(not answered)"} -> ${progress?.outcome ?? "-"}`
}

function sceneLine(e: Entry) {
  const objects: any[] = e.scene?.objects ?? []
  const kinds = [...new Set(objects.map(o => o.type))].join(", ")
  const labels = objects.flatMap(o => [o.label, o.text, o.name].filter(x => typeof x === "string")).slice(0, 8).join("; ")
  return `[scene${e.title ? ` "${e.title}"` : ""}: ${e.scene?.space?.type ?? "?"} with ${kinds || "nothing"}${labels ? `; labels: ${labels}` : ""}]`
}

export function render(transcript: Entry[]) {
  const out: string[] = []
  for (const e of transcript) {
    const tag = `(${e.turn})`
    if (e.role === "learner") out.push(`${tag} ${e.steer ? "Learner [interrupts]" : "Learner"}: ${e.text}`)
    else if (e.role === "agent") out.push(`${tag} Teacher: ${e.text}`)
    else if (e.role === "exercise") out.push(`${tag} ${card(e.pose, e.progress)}`)
    else if (e.role === "scene") out.push(`${tag} ${sceneLine(e)}`)
    else if (e.role === "check") out.push(`${tag} [pad] Learner pressed Check my work:\n${e.typed}`)
    else if (e.role === "pad") out.push(`${tag} [pad marked ${e.wrong === null ? "every line right" : `line ${e.wrong} as the first wrong one`}]`)
    else if (e.role === "reading") out.push(`${tag} [read page ${e.page}]`)
    else if (e.role === "plan") out.push(`${tag} [plan "${e.plan.title}": ${e.plan.concepts.filter((c: any) => !c.dropped).map((c: any) => c.name).join(", ")}]`)
    else if (e.role === "next") out.push(`${tag} [suggested next lesson "${e.title}"]`)
    else if (e.role === "language") out.push(`${tag} [language: lesson switched to ${e.language === "ar" ? "Arabic" : "English"}]`)
    else if (e.role === "error") out.push(`${tag} [the app showed an error: ${e.kind}]`)
  }
  return out.join("\n\n").replace(names, "[name]")
}

function prompt(s: Scenario, ...lessons: Entry[][]) {
  return [
    `Topic: ${s.topic}`,
    learnerNote(s),
    `What a good lesson on this must explain (the teacher never saw this list):\n${s.mustExplain.map((p, i) => `${i + 1}. ${p}`).join("\n")}`,
    ...(lessons.length === 1 ? [`=== Transcript ===\n${render(lessons[0])}`] : lessons.map((l, i) => `=== Transcript ${"AB"[i]} ===\n${render(l)}`)),
    "Reply with the JSON object only.",
  ].join("\n\n")
}

function cleanEnv() {
  const env: Record<string, string> = {}
  for (const [k, v] of Object.entries(process.env)) if (v !== undefined && !/^CLAUDECODE$|^CLAUDE_CODE_|^CLAUDE_PID$|^CLAUDE_EFFORT$|^CLAUDE_AGENT_SDK/.test(k)) env[k] = v
  return { ...env, ENABLE_CLAUDEAI_MCP_SERVERS: "false" }
}

async function fable(text: string, rubric: string) {
  const claude = Bun.which("claude") ?? join(homedir(), ".local/bin/claude")
  const q = query({ prompt: text, options: { pathToClaudeCodeExecutable: claude, model: "fable", cwd: tmpdir(), tools: [], settingSources: [], strictMcpConfig: true, persistSession: false, maxTurns: 1, systemPrompt: rubric, env: cleanEnv() } })
  for await (const m of q) if (m.type === "result") return { text: m.subtype === "success" ? m.result : "", cost: m.total_cost_usd ?? null, error: m.subtype === "success" ? null : m.subtype }
  return { text: "", cost: null, error: "no result" }
}

async function neon(text: string, rubric: string) {
  const found = await findAgy({ setting: process.env.SKYRA_AGY })
  if (!found) return { text: "", cost: null, error: "agy not found" }
  const mcp = startMcpServer()
  const served = mcp.open([])
  let said = ""
  const answer = Promise.withResolvers<string | null>()
  const session = new AgySession({
    chat: null,
    command: [found.path],
    home: providerHome("agy"),
    instructions: rubric,
    mcp: { url: served.url, token: served.token, tools: [] },
    model: "gemini-4-neon",
    turn: { wrote: false, posed: false, stopping: false },
    emit: (m: any) => {
      if (m.type === "text") said += m.delta
      else if (m.type === "error") answer.resolve(`error: ${m.kind} ${m.message}`)
      else if (m.type === "done") answer.resolve(null)
    },
  })
  session.send([{ type: "text", text }])
  try {
    const error = await answer.promise
    return { text: said, cost: null, error }
  } finally {
    session.close()
    served.close()
  }
}

const judges = { fable, neon } as const

function parse(text: string) {
  try {
    return JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1))
  } catch {
    return null
  }
}

export const overall = (verdict: any) => {
  const scores = Object.values(verdict?.scores ?? {}).map((x: any) => x?.score).filter((x): x is number => typeof x === "number")
  return scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : null
}

type Job = { judge: keyof typeof judges; file: string; text: string; rubric: string; record: object }

async function work(jobs: Job[], parallel: number) {
  const done = (file: string) => existsSync(file) && JSON.parse(readFileSync(file, "utf8")).verdict
  const queues = Object.keys(judges).map(judge => jobs.filter(j => j.judge === judge && !done(j.file)))
  const worker = async (queue: Job[]) => {
    for (let job = queue.shift(); job; job = queue.shift()) {
      const began = Date.now()
      const reply = await judges[job.judge](job.text, job.rubric)
      const verdict = parse(reply.text)
      writeFileSync(job.file, JSON.stringify({ ...job.record, judge: job.judge, ms: Date.now() - began, cost: reply.cost, error: reply.error, verdict, raw: verdict ? undefined : reply.text }, null, 1))
      console.log(`${job.file.split("/").slice(-2).join("/")}: ${verdict ? (verdict.better ?? overall(verdict)?.toFixed(2)) : `unparsed (${reply.error ?? "bad json"})`} in ${Math.round((Date.now() - began) / 1000)} s`)
    }
  }
  await Promise.all(queues.flatMap(queue => Array.from({ length: parallel }, () => worker(queue))))
}

if (import.meta.main) {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: { scenarios: { type: "string" }, judges: { type: "string", default: "fable,neon" }, top: { type: "string", default: "3" }, parallel: { type: "string", default: "3" } } })
  const runDir = join(benchRoot(), positionals[0] ?? "")
  if (!positionals[0] || !existsSync(join(runDir, "lessons"))) throw new Error("usage: bun bench/judge.ts <run> [--scenarios a,b] [--judges fable,neon] [--top 3] [--parallel 3]")
  const wanted = values.scenarios?.split(",")
  const picked = values.judges!.split(",") as (keyof typeof judges)[]
  const parallel = Number(values.parallel)
  const lessons = readdirSync(join(runDir, "lessons")).filter(d => existsSync(join(runDir, "lessons", d, "metrics.json")))
  const chosen = scenarios.filter(s => !wanted || wanted.includes(s.id))
  const taught = (s: Scenario) => lessons.filter(d => d.startsWith(`${s.id}--`)).map(d => d.slice(s.id.length + 2)).sort()
  const transcript = (s: Scenario, t: string): Entry[] => JSON.parse(readFileSync(join(runDir, "lessons", `${s.id}--${t}`, "lesson.json"), "utf8")).transcript
  const dirOf = (s: Scenario) => join(runDir, "judge", s.id)
  for (const s of chosen) mkdirSync(dirOf(s), { recursive: true })
  await work(
    chosen.flatMap(s => taught(s).flatMap(t => picked.map(judge => ({ judge, file: join(dirOf(s), `${t}.${judge}.json`), text: prompt(s, transcript(s, t)), rubric: scoreRubric, record: { kind: "score", scenario: s.id, teacher: t } })))),
    parallel,
  )
  const pairs = chosen.flatMap(s => {
    const score = (t: string) => {
      const all = picked.map(judge => join(dirOf(s), `${t}.${judge}.json`)).filter(existsSync).map(f => overall(JSON.parse(readFileSync(f, "utf8")).verdict))
      return all.length ? all.reduce((a, b) => a + (b ?? 0), 0) / all.length : 0
    }
    const top = taught(s).sort((a, b) => score(b) - score(a)).slice(0, Number(values.top)).sort()
    console.log(`${s.id} top ${top.length}: ${top.map(t => `${t} ${score(t).toFixed(2)}`).join(", ")}`)
    return top.flatMap((x, i) => top.slice(i + 1).flatMap(y => picked.map((judge, k) => {
      const [a, b] = k % 2 === 0 ? [x, y] : [y, x]
      return { judge, file: join(dirOf(s), `${x}__${y}.${judge}.json`), text: prompt(s, transcript(s, a), transcript(s, b)), rubric: pairRubric, record: { kind: "pair", scenario: s.id, A: a, B: b } }
    })))
  })
  await work(pairs, parallel)
  process.exit(0)
}
