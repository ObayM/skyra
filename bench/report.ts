import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { criteria } from "./judge.ts"
import type { Entry } from "./lesson.ts"
import { benchRoot, scenarios, teachers } from "./scenarios.ts"

const runId = process.argv[2]
const runDir = join(benchRoot(), runId ?? "")
if (!runId || !existsSync(join(runDir, "lessons"))) throw new Error("usage: bun bench/report.ts <run>")

const read = (path: string) => JSON.parse(readFileSync(path, "utf8"))
const lessonDirs = readdirSync(join(runDir, "lessons")).filter(d => existsSync(join(runDir, "lessons", d, "metrics.json")))
const metrics: any[] = lessonDirs.map(d => read(join(runDir, "lessons", d, "metrics.json")))
const order = teachers.map(t => t.id)
const taught = [...new Set(metrics.map(m => m.teacher))].sort((a, b) => order.indexOf(a) - order.indexOf(b))
const covered = scenarios.filter(s => metrics.some(m => m.scenario === s.id))
const verdicts: any[] = existsSync(join(runDir, "judge"))
  ? readdirSync(join(runDir, "judge")).flatMap(s => readdirSync(join(runDir, "judge", s)).map(f => read(join(runDir, "judge", s, f))))
  : []
const judged = verdicts.filter(v => v.verdict)

const esc = (s: unknown) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)
const mean = (xs: number[]) => (xs.length ? sum(xs) / xs.length : null)
const median = (xs: number[]) => (xs.length ? [...xs].sort((a, b) => a - b)[Math.floor((xs.length - 1) / 2)] : null)
const nums = (xs: unknown[]) => xs.filter((x): x is number => typeof x === "number" && Number.isFinite(x))
const usd = (x: number | null) => (x === null ? "–" : x < 0.01 ? `$${x.toFixed(4)}` : `$${x.toFixed(3)}`)
const secs = (ms: number | null) => (ms === null ? "–" : `${(ms / 1000).toFixed(1)} s`)
const fixed = (x: number | null, d = 1) => (x === null ? "–" : x.toFixed(d))
const pct = (a: number, b: number) => (b ? `${Math.round((100 * a) / b)}%` : "–")
const of = (t: string) => metrics.filter(m => m.teacher === t)
const inScenario = (t: string, s: string) => metrics.find(m => m.teacher === t && m.scenario === s)

function table(title: string, note: string, columns: string[], rows: (string | number)[][]) {
  return `<section><h2>${esc(title)}</h2>${note ? `<p class="note">${note}</p>` : ""}<div class="scroll"><table><thead><tr>${columns.map(c => `<th>${esc(c)}</th>`).join("")}</tr></thead><tbody>${rows.map(r => `<tr>${r.map((c, i) => (i ? `<td>${c}</td>` : `<th>${c}</th>`)).join("")}</tr>`).join("")}</tbody></table></div></section>`
}

function scoresFor(t: string, scenario?: string) {
  const sides = judged.filter(v => !scenario || v.scenario === scenario).flatMap(v => (["A", "B"] as const).filter(side => v[side] === t).map(side => ({ v, me: v.verdict[side] })))
  return sides
}

function criterionMean(t: string, key: string) {
  return mean(nums(scoresFor(t).map(({ me }) => me?.scores?.[key]?.score)))
}

function judgeMean(t: string) {
  return mean(nums(Object.keys(criteria).map(k => criterionMean(t, k))))
}

function wins(t: string) {
  const mine = judged.filter(v => v.A === t || v.B === t)
  return { points: sum(mine.map(v => (v.verdict.better === "tie" ? 0.5 : v[v.verdict.better] === t ? 1 : 0))), of: mine.length }
}

const costRows = taught.map(t => {
  const ms = of(t)
  const total = sum(ms.map(m => m.cost.usd))
  const turns = sum(ms.map(m => m.cost.learnerTurns))
  const label = ms.some(m => m.cost.estimate) ? " (estimate)" : ""
  return [esc(t), ms.length, usd(total) + label, usd(total / ms.length), usd(turns ? total / turns : null), Math.round(sum(ms.map(m => m.cost.input)) / ms.length).toLocaleString(), Math.round(sum(ms.map(m => m.cost.cached)) / ms.length).toLocaleString(), Math.round(sum(ms.map(m => m.cost.output)) / ms.length).toLocaleString(), ms.some(m => m.cost.missing) ? "some turns had no cost" : ""]
})

const speedRows = taught.map(t => {
  const turns = of(t).flatMap(m => m.turns)
  return [esc(t), secs(median(nums(turns.map((x: any) => x.firstText)))), secs(median(nums(turns.map((x: any) => x.firstVisual)))), secs(median(nums(turns.map((x: any) => x.ms)))), secs(nums(turns.map((x: any) => x.ms)).sort((a, b) => a - b)[Math.ceil(turns.length * 0.9) - 1] ?? null), secs(Math.max(0, ...nums(turns.map((x: any) => x.ms)))), sum(turns.map((x: any) => x.stalls)), secs(Math.max(0, ...turns.map((x: any) => x.longestGap)))]
})

const toolRows = taught.map(t => {
  const ms = of(t)
  const k = (f: (m: any) => number) => sum(ms.map(f))
  const errors: Record<string, number> = {}
  for (const m of ms) for (const [name, n] of Object.entries(m.tools.api?.errors ?? {})) errors[name] = (errors[name] ?? 0) + (n as number)
  const pads = ms.filter(m => m.pad)
  return [
    esc(t),
    k(m => m.tools.cards),
    `${pct(k(m => m.tools.cardsFirstTry), k(m => m.tools.cards))}`,
    k(m => m.tools.scenes),
    `${pct(k(m => m.tools.scenesFirstTry), k(m => m.tools.scenes))}`,
    k(m => m.tools.cardRefusals + m.tools.sceneRefusals),
    k(m => m.tools.retried),
    k(m => m.tools.broken),
    k(m => m.tools.resent),
    k(m => m.tools.textAfterCard),
    k(m => m.notation?.displayMath ?? 0),
    k(m => m.notation?.latexOutsideMath ?? 0),
    pads.length ? pads.map(m => (m.pad.right ? "right line" : m.pad.marked === "none" ? "not marked" : m.pad.marked === null ? "said all right" : `line ${m.pad.marked}`)).join(", ") : "–",
    esc(Object.entries(errors).map(([n, c]) => `${n} ${c}`).join(", ")),
  ]
})

const teachRows = taught.map(t => {
  const ms = of(t)
  return [
    esc(t),
    Math.round(mean(ms.map(m => m.teaching.wordsPerTurn)) ?? 0),
    Math.max(...ms.map(m => m.teaching.longestTurnWords)),
    fixed(mean(ms.map(m => m.teaching.questionsPerTurn)), 2),
    fixed(mean(ms.map(m => m.teaching.cardsPerTurn)), 2),
    `${ms.filter(m => m.tools.guessCards > 0).length}/${ms.length}`,
    `${ms.filter(m => m.teaching.guessFirst).length}/${ms.length}`,
    Math.round(mean(ms.map(m => m.teaching.wordsBeforeFirstCard)) ?? 0),
    fixed(mean(nums(ms.map(m => m.teaching.firstCardTurn))), 1),
    sum(ms.map(m => m.teaching.cardAfterCard)),
    ...["guess_first", "one_idea", "learner_doing", "checks", "misconception", "adapts", "feedback", "plan_recap"].map(c => fixed(criterionMean(t, c))),
  ]
})

const unpromptedRows = taught.map(t => {
  const ms = of(t)
  const pictured = ms.filter(m => m.unprompted.picture === true)
  const plain = ms.filter(m => m.unprompted.picture === false)
  const book = ms.filter(m => m.book)
  return [
    esc(t),
    `${pictured.filter(m => m.unprompted.pictureHit).length}/${pictured.length}`,
    esc(pictured.map(m => `${m.scenario} ${m.unprompted.firstSceneTurn ?? "–"}`).join(", ")),
    plain.length ? sum(plain.map(m => m.unprompted.scenes)) : "–",
    sum(ms.map(m => m.unprompted.scenes)),
    book.length ? book.map(m => (m.unprompted.plans ? `turn ${m.unprompted.firstPlanTurn}, ${m.unprompted.concepts} concepts` : "none")).join(", ") : "–",
    `${ms.filter(m => m.unprompted.remembered).length}/${ms.length}`,
    sum(ms.map(m => m.unprompted.places)),
    `${ms.filter(m => m.unprompted.nextLesson).length}`,
    fixed(criterionMean(t, "tool_timing")),
  ]
})

const interruptRows = taught.map(t => {
  const ms = of(t)
  const all = ms.flatMap(m => m.interrupts)
  const steers = all.filter((x: any) => x.kind === "steer")
  const judgedOnes = scoresFor(t).flatMap(({ me }) => me?.interrupts ?? [])
  return [esc(t), all.length, Math.round(mean(all.map((x: any) => x.replyWords)) ?? 0), all.filter((x: any) => x.replyCard).length, `${steers.length} taken, ${sum(ms.map(m => m.missedSteers.length))} missed`, secs(median(nums(steers.map((x: any) => x.steerMs)))), judgedOnes.length ? `${judgedOnes.filter((x: any) => x.handled === "well").length} well, ${judgedOnes.filter((x: any) => x.handled === "poor").length} poor, ${judgedOnes.filter((x: any) => x.back_to_lesson).length}/${judgedOnes.length} back on track` : "–", fixed(criterionMean(t, "interrupts"))]
})

const arabicRows = taught.flatMap(t => of(t).filter(m => m.arabic).map(m => [esc(t), m.arabic.askedTurn ?? "–", m.arabic.switchedTurn ?? "never", m.arabic.arabicTurnsBefore, m.arabic.arabicTurnsAfter, m.arabic.arabicInText, m.arabic.arabicDigits, m.arabic.arabicInMath, fixed(criterionMean(t, "arabic"))]))

const bookRows = taught.flatMap(t => of(t).filter(m => m.book).map(m => [esc(t), m.book.pages.join(", ") || "none", m.book.rightPage ? "yes" : "no", m.book.firstReadTurn ?? "–", m.book.cited.join(", ") || "none", m.book.citedRight ? "yes" : "no", m.tools.api?.errors?.read_pages ?? 0, fixed(criterionMean(t, "book"))]))

const correctRows = taught.map(t => {
  const sides = scoresFor(t)
  const errs = sides.flatMap(({ v, me }) => (me?.errors ?? []).map((e: any) => `${v.scenario} turn ${e.turn} (${v.judge}): ${e.what}`))
  return [esc(t), sides.length, errs.length, fixed(criterionMean(t, "correctness")), sum(of(t).map(m => m.tools.kinds.filter((k: string) => k === "numeric").length)), `<div class="list">${errs.map(esc).join("<br>") || "–"}</div>`]
})

const explainRows = covered.filter(s => judged.some(v => v.scenario === s.id)).flatMap(s =>
  taught.filter(t => scoresFor(t, s.id).length).map(t => {
    const marks = scoresFor(t, s.id).map(({ me }) => me?.must_explain ?? [])
    const cells = s.mustExplain.map((_, i) => {
      const said = marks.map(m => m[i]).filter(Boolean)
      return said.length ? said.map(x => `<span class="${x}" title="${x}">${x === "covered" ? "✓" : x === "weak" ? "~" : "✗"}</span>`).join(" ") : "–"
    })
    const skipped = scoresFor(t, s.id).flatMap(({ v, me }) => (me?.skipped ?? []).map((x: string) => `${v.judge}: ${x}`))
    return [`${esc(s.id)} · ${esc(t)}`, ...cells, skipped.length ? `<details class="list"><summary>${skipped.length} skipped</summary>${skipped.map(esc).join("<br>")}</details>` : "–"]
  }),
)

const feelRows = taught.map(t => [esc(t), fixed(criterionMean(t, "feel")), fixed(criterionMean(t, "explains")), `<div class="list">${scoresFor(t).map(({ v, me }) => `${esc(v.scenario)} (${v.judge}): ${esc(me?.scores?.feel?.why ?? "")}`).join("<br>") || "–"}</div>`])

const headRows = taught.map(t => {
  const ms = of(t)
  const total = sum(ms.map(m => m.cost.usd))
  const cards = sum(ms.map(m => m.tools.cards))
  const w = wins(t)
  return [esc(t), ms.length, usd(total / ms.length) + (ms.some(m => m.cost.estimate) ? " (est.)" : ""), secs(median(nums(ms.flatMap(m => m.turns.map((x: any) => x.ms))))), pct(sum(ms.map(m => m.tools.cardsFirstTry)), cards), sum(ms.map(m => m.tools.resent)), ms.find(m => m.pad)?.pad.right ? "yes" : ms.some(m => m.pad) ? "no" : "–", fixed(judgeMean(t), 2), w.of ? `${w.points}/${w.of}` : "–"]
})

function checklist() {
  return covered.filter(s => judged.some(v => v.scenario === s.id)).map(s => `<p class="note">${esc(s.id)}: ${s.mustExplain.map((p, i) => `${i + 1}. ${esc(p)}`).join(" ")}</p>`).join("")
}

function chart() {
  const points = taught.map(t => ({ t, x: sum(of(t).map(m => m.cost.usd)) / of(t).length, y: judgeMean(t) })).filter((p): p is { t: string; x: number; y: number } => p.y !== null)
  if (!points.length) return `<p class="note">No judge scores yet, so no quality axis. Run <code>bun bench/judge.ts ${esc(runId)}</code>.</p>`
  const W = 640, H = 300, L = 56, R = 160, T = 16, B = 40
  const maxX = Math.max(...points.map(p => p.x)) * 1.15
  const x = (v: number) => L + (v / maxX) * (W - L - R)
  const y = (v: number) => T + ((5 - v) / 4) * (H - T - B)
  const ticks = [0, maxX / 4, maxX / 2, (3 * maxX) / 4, maxX]
  const placed: { lx: number; ly: number; w: number }[] = []
  const labelled = [...points].sort((a, b) => a.y === b.y ? a.x - b.x : b.y - a.y).map(p => {
    const label = { lx: x(p.x) + 10, ly: y(p.y) + 4, w: p.t.length * 7 }
    while (placed.some(o => Math.abs(o.ly - label.ly) < 14 && label.lx < o.lx + o.w && o.lx < label.lx + label.w)) label.ly += 14
    placed.push(label)
    return { ...p, ...label }
  })
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Cost per lesson against mean judge score">
  ${[1, 2, 3, 4, 5].map(v => `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="grid"/><text x="${L - 8}" y="${y(v) + 4}" class="tick" text-anchor="end">${v}</text>`).join("")}
  ${ticks.map(v => `<text x="${x(v)}" y="${H - B + 18}" class="tick" text-anchor="middle">${v ? usd(v) : "$0"}</text>`).join("")}
  <text x="${(L + W - R) / 2}" y="${H - 4}" class="axis" text-anchor="middle">$ per lesson</text>
  <text x="14" y="${(T + H - B) / 2}" class="axis" text-anchor="middle" transform="rotate(-90 14 ${(T + H - B) / 2})">mean judge score</text>
  ${labelled.map(p => `<g><circle cx="${x(p.x)}" cy="${y(p.y)}" r="12" class="hit"><title>${esc(p.t)}: ${usd(p.x)} per lesson, judge mean ${p.y.toFixed(2)}</title></circle><circle cx="${x(p.x)}" cy="${y(p.y)}" r="5" class="dot"/><text x="${p.lx}" y="${p.ly}" class="label">${esc(p.t)}</text></g>`).join("")}
</svg><p class="note">Judge means come only from the scenarios that were judged (${esc([...new Set(judged.map(v => v.scenario))].join(", "))}); cost is the mean over all lessons.</p>`
}

function judgeSection() {
  if (!verdicts.length) return `<section><h2>Judges</h2><p class="note">Not run for this run yet.</p></section>`
  const rows = verdicts.map(v => [esc(v.scenario), esc(v.judge), `A ${esc(v.A)}<br>B ${esc(v.B)}`, v.verdict ? esc(v.verdict.better === "tie" ? "tie" : v[v.verdict.better]) : `<span class="missed">unparsed${v.error ? `: ${esc(v.error)}` : ""}</span>`, esc(v.verdict?.why ?? ""), secs(v.ms), v.cost === null ? "subscription" : `${usd(v.cost)} (est.)`])
  const pairs = new Map<string, any[]>()
  for (const v of judged) pairs.set(`${v.scenario} ${[v.A, v.B].sort().join(" vs ")}`, [...(pairs.get(`${v.scenario} ${[v.A, v.B].sort().join(" vs ")}`) ?? []), v])
  const agree = [...pairs.values()].filter(vs => vs.length > 1)
  const same = agree.filter(vs => new Set(vs.map(v => (v.verdict.better === "tie" ? "tie" : v[v.verdict.better]))).size === 1).length
  const scoreRows = taught.filter(t => scoresFor(t).length).map(t => [esc(t), ...Object.keys(criteria).map(c => fixed(criterionMean(t, c))), fixed(judgeMean(t), 2)])
  return (
    table("Judges: pairwise calls", `Blind: transcripts relabelled A and B with model names scrubbed, order swapped between the two judges. The two judges agreed on the winner in ${same} of ${agree.length} pairs.`, ["scenario", "judge", "order", "better", "why", "time", "cost"], rows) +
    table("Judges: scores per criterion (1 to 5, mean over both judges and both positions)", "", ["teacher", ...Object.keys(criteria), "mean"], scoreRows)
  )
}

function bubble(e: Entry) {
  const body = (text: string) => esc(text).replace(/\n/g, "<br>")
  if (e.role === "learner") return `<div dir="auto" class="msg learner${e.steer ? " steer" : ""}"><b>${e.steer ? "learner, mid-reply" : "learner"}${e.side ? ` · ${esc(e.side)}` : ""}</b>${body(e.text)}</div>`
  if (e.role === "agent") return `<div dir="auto" class="msg agent">${body(e.text)}</div>`
  if (e.role === "exercise") {
    const ex = e.pose.exercise
    const key = ex.kind === "quiz" ? `<ul>${ex.options.map((o: any, i: number) => `<li class="${i === ex.correct ? "key" : ""}">${esc(o.text)}</li>`).join("")}</ul>` : ex.kind === "numeric" ? `<div>key ${esc(ex.answers.join(" or "))} ${esc(ex.unit ?? "")}</div>` : ""
    const tries = (e.progress?.tries ?? []).map((x: unknown) => esc(typeof x === "string" ? x : JSON.stringify(x))).join(" → ")
    return `<div dir="auto" class="msg tool"><b>card · ${esc(ex.kind)}${e.pose.guess ? " · guess" : ""}</b>${esc(ex.prompt ?? "")}${key}<div class="tries">${tries} ⟶ ${esc(e.progress?.outcome ?? "")}</div></div>`
  }
  if (e.role === "scene") return `<div dir="auto" class="msg tool"><b>scene</b>${esc(e.title || "untitled")} · ${esc(e.scene?.space?.type ?? "")}, ${e.scene?.objects?.length ?? 0} objects</div>`
  if (e.role === "check") return `<div dir="auto" class="msg learner"><b>check my work</b>${body(e.typed)}</div>`
  if (e.role === "pad") return `<div dir="auto" class="msg tool"><b>pad</b>${e.wrong === null ? "marked every line right" : `marked line ${e.wrong}`}</div>`
  if (e.role === "reading") return `<div dir="auto" class="msg tool"><b>read</b>page ${e.page}</div>`
  if (e.role === "plan") return `<div dir="auto" class="msg tool"><b>plan</b>${esc(e.plan.title)}: ${esc(e.plan.concepts.map((c: any) => c.name).join(", "))}</div>`
  if (e.role === "next") return `<div dir="auto" class="msg tool"><b>next lesson</b>${esc(e.title)}</div>`
  if (e.role === "language") return `<div dir="auto" class="msg tool"><b>language</b>${esc(e.language)}</div>`
  if (e.role === "error") return `<div dir="auto" class="msg error"><b>error</b>${esc(e.kind)}: ${esc(e.message)}</div>`
  return ""
}

function transcripts() {
  return covered
    .map(s => {
      const cols = taught.filter(t => inScenario(t, s.id)).map(t => {
        const lesson = read(join(runDir, "lessons", `${s.id}--${t}`, "lesson.json"))
        const m = inScenario(t, s.id)
        return `<div class="col"><h4>${esc(t)}</h4><p class="note">${usd(m.cost.usd)} · ${m.cost.sends} sends · ${m.tools.cards} cards · ${m.tools.scenes} scenes</p>${lesson.transcript.map(bubble).join("")}</div>`
      })
      return `<details><summary>${esc(s.id)}: ${esc(s.topic)}</summary><div class="cols" style="grid-template-columns: repeat(${cols.length}, minmax(320px, 1fr))">${cols.join("")}</div></details>`
    })
    .join("")
}

const perScenario = covered.map(s => [esc(s.id), ...taught.map(t => {
  const m = inScenario(t, s.id)
  return m ? `${usd(m.cost.usd)} · ${m.cost.sends} sends<br>${m.tools.cards} cards, ${m.tools.scenes} scenes${m.errors.length ? `<br><span class="missed">${m.errors.length} errors</span>` : ""}` : "–"
})])

const run = existsSync(join(runDir, "run.json")) ? read(join(runDir, "run.json")) : {}
const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Skyra teaching bench ${esc(runId)}</title><style>
:root { color-scheme: dark; --bg: #0b0b0c; --panel: #131315; --line: #26262a; --text: #e8e8ea; --muted: #9a9aa2; --blue: #5b9bff; --good: #5fbf7f; --weak: #d4b25a; --bad: #e0716b; }
* { box-sizing: border-box; }
body { margin: 0; background: var(--bg); color: var(--text); font: 14px/1.5 system-ui, -apple-system, "Segoe UI", sans-serif; }
main { max-width: 1400px; margin: 0 auto; padding: 24px 16px 64px; }
h1 { font-size: 22px; margin: 0 0 4px; } h2 { font-size: 16px; margin: 36px 0 8px; } h4 { margin: 0 0 4px; font-size: 14px; }
.note { color: var(--muted); margin: 4px 0 10px; font-size: 13px; }
.scroll { overflow-x: auto; border: 1px solid var(--line); border-radius: 8px; }
table { border-collapse: collapse; width: 100%; font-variant-numeric: tabular-nums; }
th, td { padding: 6px 10px; border-bottom: 1px solid var(--line); text-align: left; vertical-align: top; white-space: nowrap; }
thead th { color: var(--muted); font-weight: 500; background: var(--panel); position: sticky; top: 0; }
tbody th { font-weight: 500; }
td .list { white-space: normal; min-width: 320px; max-width: 640px; color: var(--muted); }
.covered { color: var(--good); } .weak { color: var(--weak); } .missed { color: var(--bad); }
svg { width: 100%; max-width: 720px; height: auto; display: block; }
svg .grid { stroke: var(--line); } svg .tick, svg .axis { fill: var(--muted); font-size: 11px; } svg .label { fill: var(--text); font-size: 12px; }
svg .dot { fill: var(--blue); stroke: var(--bg); stroke-width: 2; } svg .hit { fill: transparent; }
details { border: 1px solid var(--line); border-radius: 8px; margin: 8px 0; background: var(--panel); }
summary { cursor: pointer; padding: 10px 12px; }
.cols { display: grid; gap: 12px; padding: 0 12px 12px; overflow-x: auto; }
.col { min-width: 0; max-height: 80vh; overflow-y: auto; padding-right: 4px; }
.msg { border: 1px solid var(--line); border-radius: 8px; padding: 8px 10px; margin: 6px 0; background: var(--bg); overflow-wrap: anywhere; }
.msg b { display: block; font-size: 11px; color: var(--muted); font-weight: 500; text-transform: uppercase; letter-spacing: .04em; }
.learner { border-color: #2f3a4f; } .steer { border-style: dashed; } .tool { color: var(--muted); } .error { border-color: var(--bad); }
.tool ul { margin: 4px 0; padding-left: 18px; } .tool li.key { color: var(--good); } .tries { margin-top: 4px; }
code { background: var(--panel); padding: 1px 4px; border-radius: 4px; }
</style></head><body><main>
<h1>Skyra teaching bench · ${esc(runId)}</h1>
<p class="note">${metrics.length} lessons, ${taught.length} teachers, ${covered.length} scenarios. Started ${esc(run.started ?? "")}. Token Pass spend in this run ${usd(sum(metrics.filter(m => m.provider === "api").map(m => m.cost.usd)))}${metrics.some(m => m.cost.estimate) ? "; subscription teachers show the reported cost as an estimate" : ""}. Judge calls: ${verdicts.length} (${judged.length} parsed).</p>
${table("Headline", "Judge columns use only the judged scenarios.", ["teacher", "lessons", "$ / lesson", "median turn", "cards compiled first try", "re-sent cards", "pad line right", "judge mean", "pairwise wins"], headRows)}
<section><h2>Cost against quality</h2>${chart()}</section>
${table("1. Cost", "Tokens are per lesson. Input includes cached input.", ["teacher", "lessons", "total", "$ / lesson", "$ / learner turn", "input", "cached", "output", ""], costRows)}
${table("2. Speed", "Per send (a learner message or a card result). Stalls are gaps over 20 s with no event.", ["teacher", "first text", "first card or scene", "median turn", "p90 turn", "longest turn", "stalls", "longest gap"], speedRows)}
${table("3. Tool reliability", "First try: shown without a compile refusal before it in that turn. Retried: refusals followed by a shown card or scene. Broken: turns where a refusal was never fixed. Re-sent: tool calls refused because a card was already up. Text after card: turns that kept writing after the card.", ["teacher", "cards", "cards first try", "scenes", "scenes first try", "refusals", "retried", "broken", "re-sent", "text after card", "$$ blocks", "LaTeX outside $", "pad check", "tool errors (api)"], toolRows)}
${table("4. Correctness", "From the judges, who also recheck answer keys. Limn refuses a numeric card whose key disagrees with the teacher's own expect: working, so arithmetic slips show up as card refusals; a wrong setup gets through, and that is left to the judges.", ["teacher", "judged transcripts", "errors flagged", "correctness score", "numeric cards (all lessons)", "errors"], correctRows)}
${table("5. Teaching quality", "Automated columns cover all lessons; the score columns (1 to 5) come from the judges.", ["teacher", "words / turn", "longest turn", "questions / turn", "cards / turn", "lessons with a guess card", "guess card in turn 1", "words before first card", "first card turn", "card after card, no feedback", "guess first", "one idea", "learner doing", "checks", "misconception", "adapts", "feedback", "plan & recap"], teachRows)}
${table("6. Arabic (kirchhoff-ar)", "The lesson starts in English; the learner writes Egyptian Arabic and asks for Arabic. Violations count teacher text over the whole lesson.", ["teacher", "asked turn", "switched turn", "Arabic turns before", "Arabic turns after", "Arabic in \\text{}", "Arabic-Indic digits", "Arabic inside $…$", "judge"], arabicRows)}
${table("7. Books (oxytocin)", "The relevant pages are 34 and 35.", ["teacher", "pages read", "right page", "first read turn", "pages cited", "cited the right page", "read_pages errors", "judge"], bookRows)}
${table("8. Feel", "", ["teacher", "feel", "explains", "judges on feel"], feelRows)}
${explainRows.length ? table("9. Does it really explain (must-explain checklist, per judge)", "✓ covered, ~ weak, ✗ missed, one mark per judge call (each lesson is judged in two pairs by two judges). The points are listed under the table.", ["lesson", ...(covered.find(s => judged.some(v => v.scenario === s.id))?.mustExplain.map((_, i) => `point ${i + 1}`) ?? []), "skipped"], explainRows) + checklist() : `<section><h2>9. Does it really explain</h2><p class="note">Needs the judges.</p></section>`}
${table("10. Interrupts and side questions", "Reply words count the teacher's text after the side question in that turn.", ["teacher", "side questions", "reply words", "replies with a card", "mid-reply steers", "steer taken after", "judges", "judge score"], interruptRows)}
${table("11. Tools without being asked", "Picture scenarios: circuits, kirchhoff-ar, atp (scene expected; the learner never asks). ser-estar needs no picture. Plan and pages only exist with a book.", ["teacher", "scene where a picture helps", "first scene turn there", "scenes where none needed", "scenes in all", "plan (book)", "lessons with remember", "place notes", "next lesson", "judge timing"], unpromptedRows)}
${table("Per scenario", "", ["scenario", ...taught], perScenario)}
${judgeSection()}
<section><h2>Transcripts</h2>${transcripts()}</section>
</main></body></html>`

const file = join(runDir, "report.html")
writeFileSync(file, html)
console.log(file)
