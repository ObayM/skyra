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
const scored = judged.filter(v => v.kind === "score")
const paired = judged.filter(v => v.kind === "pair")
const judgeNames = [...new Set(verdicts.map(v => v.judge))].sort()
const scoredLesson = (m: any, j: string) => scored.some(v => v.judge === j && v.teacher === m.teacher && v.scenario === m.scenario)
const coverage = (j: string) => metrics.filter(m => scoredLesson(m, j)).length
const complete = judgeNames.filter(j => coverage(j) === metrics.length)
const ranked = complete.length ? complete : judgeNames
const partial = judgeNames.filter(j => !ranked.includes(j))
const judgeLabel = (j: string) => `${j} mean${partial.includes(j) ? ` (${coverage(j)} of ${metrics.length} lessons)` : ""}`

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

function scoresFor(t: string, scenario?: string, judge?: string) {
  return scored.filter(v => v.teacher === t && (!scenario || v.scenario === scenario) && (judge ? v.judge === judge : ranked.includes(v.judge))).map(v => ({ v, me: v.verdict }))
}

function criterionMean(t: string, key: string, judge?: string) {
  return mean(nums(scoresFor(t, undefined, judge).map(({ me }) => me?.scores?.[key]?.score)))
}

function judgeMean(t: string, judge?: string) {
  return mean(nums(Object.keys(criteria).map(k => criterionMean(t, k, judge))))
}

const teaching = ["explains", "guess_first", "one_idea", "learner_doing", "checks", "misconception", "adapts", "feedback", "interrupts", "tool_timing", "plan_recap"]

function wins(t: string) {
  const mine = paired.filter(v => v.A === t || v.B === t)
  return { points: sum(mine.map(v => (v.verdict.better === "tie" ? 0.5 : v[v.verdict.better] === t ? 1 : 0))), of: mine.length }
}

const price = (t: string) => (of(t).some(m => m.cost.usd > 0) ? sum(of(t).map(m => m.cost.usd)) / of(t).length : null)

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
    `${sum(ms.map(m => m.unprompted.stuckShown ?? 0))}/${sum(ms.map(m => m.unprompted.stuck ?? 0))}`,
    `${sum(ms.map(m => m.unprompted.wrongGuessesShown ?? 0))}/${sum(ms.map(m => m.unprompted.wrongGuesses ?? 0))}`,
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

const explained = covered.filter(s => scored.some(v => v.scenario === s.id))
const points = Math.max(0, ...explained.map(s => s.mustExplain.length))

const explainRows = explained.flatMap(s =>
  taught.filter(t => scoresFor(t, s.id).length).map(t => {
    const marks = scoresFor(t, s.id).map(({ me }) => me?.must_explain ?? [])
    const cells = Array.from({ length: points }, (_, i) => {
      if (i >= s.mustExplain.length) return ""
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
  const cards = sum(ms.map(m => m.tools.cards))
  const book = ms.find(m => m.book)?.book
  const p = price(t)
  const w = wins(t)
  return [
    esc(t),
    esc(ms[0].effort || "none sent"),
    ms.length,
    p === null ? "no price" : usd(p) + (ms.some(m => m.cost.estimate) ? " (est.)" : ""),
    secs(median(nums(ms.flatMap(m => m.turns.map((x: any) => x.ms))))),
    pct(sum(ms.map(m => m.tools.cardsFirstTry)), cards),
    sum(ms.map(m => m.tools.resent)),
    ms.find(m => m.pad)?.pad.right ? "yes" : ms.some(m => m.pad) ? "no" : "–",
    book ? `${book.rightPage ? "read" : "not read"}, ${book.citedRight ? "cited" : "not cited"}` : "–",
    fixed(judgeMean(t), 2),
    ...judgeNames.map(j => fixed(judgeMean(t, j), 2)),
    ...(paired.length ? [w.of ? `${w.points}/${w.of}` : "–"] : []),
  ]
})

function ranking(rows: [string, (t: string) => number | null, boolean, (x: number) => string][]) {
  return rows.map(([name, value, low, show]) => {
    const ranked = taught.map(t => ({ t, x: value(t) })).filter((r): r is { t: string; x: number } => r.x !== null).sort((a, b) => (low ? a.x - b.x : b.x - a.x))
    return [esc(name), ...taught.map((_, i) => (ranked[i] ? `${esc(ranked[i].t)} <span class="muted">${show(ranked[i].x)}</span>` : ""))]
  })
}

const firstTry = (t: string) => {
  const ms = of(t)
  const shown = sum(ms.map(m => m.tools.cards + m.tools.scenes))
  return shown ? sum(ms.map(m => m.tools.cardsFirstTry + m.tools.scenesFirstTry)) / shown : null
}

const briefRanks = ranking([
  ["cost ($ / lesson)", price, true, x => usd(x)],
  ["speed (median turn)", t => median(nums(of(t).flatMap(m => m.turns.map((x: any) => x.ms)))), true, secs],
  ["tool reliability (cards and scenes first try)", firstTry, false, x => `${Math.round(100 * x)}%`],
  ["correctness", t => criterionMean(t, "correctness"), false, x => x.toFixed(2)],
  ["teaching quality (mean of the teaching criteria)", t => mean(nums(teaching.map(c => criterionMean(t, c)))), false, x => x.toFixed(2)],
  ["Arabic", t => criterionMean(t, "arabic"), false, x => x.toFixed(2)],
  ["books", t => criterionMean(t, "book"), false, x => x.toFixed(2)],
  ["feel", t => criterionMean(t, "feel"), false, x => x.toFixed(2)],
  ["all judge criteria", t => judgeMean(t), false, x => x.toFixed(2)],
])

const criterionRanks = ranking(Object.keys(criteria).map(c => [c, (t: string) => criterionMean(t, c), false, (x: number) => x.toFixed(2)] as [string, (t: string) => number | null, boolean, (x: number) => string]))

function checklist() {
  return covered.filter(s => scored.some(v => v.scenario === s.id)).map(s => `<p class="note">${esc(s.id)}: ${s.mustExplain.map((p, i) => `${i + 1}. ${esc(p)}`).join(" ")}</p>`).join("")
}

function chart() {
  const all = taught.map(t => ({ t, x: price(t), y: judgeMean(t) })).filter((p): p is { t: string; x: number | null; y: number } => p.y !== null)
  if (!all.length) return `<p class="note">No judge scores yet, so no quality axis. Run <code>bun bench/judge.ts ${esc(runId)}</code>.</p>`
  const W = 720, H = 320, L = 56, R = 170, T = 16, B = 40, free = 70
  const priced = nums(all.map(p => p.x))
  const lo = Math.log10(Math.min(...priced) / 1.5), hi = Math.log10(Math.max(...priced) * 1.5)
  const x = (v: number | null) => (v === null ? L + free / 2 : L + free + ((Math.log10(v) - lo) / (hi - lo)) * (W - L - R - free))
  const y = (v: number) => T + ((5 - v) / 4) * (H - T - B)
  const ticks = Array.from({ length: Math.floor(hi) - Math.ceil(lo) + 1 }, (_, i) => 10 ** (Math.ceil(lo) + i))
  const placed: { lx: number; ly: number; w: number }[] = []
  const labelled = [...all].sort((a, b) => (a.y === b.y ? (a.x ?? 0) - (b.x ?? 0) : b.y - a.y)).map(p => {
    const label = { lx: x(p.x) + 10, ly: y(p.y) + 4, w: p.t.length * 7 }
    while (placed.some(o => Math.abs(o.ly - label.ly) < 14 && label.lx < o.lx + o.w && o.lx < label.lx + label.w)) label.ly += 14
    placed.push(label)
    return { ...p, ...label }
  })
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Cost per lesson against mean judge score">
  ${[1, 2, 3, 4, 5].map(v => `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="grid"/><text x="${L - 8}" y="${y(v) + 4}" class="tick" text-anchor="end">${v}</text>`).join("")}
  <line x1="${L + free}" x2="${L + free}" y1="${T}" y2="${H - B}" class="grid"/>
  <text x="${x(null)}" y="${H - B + 18}" class="tick" text-anchor="middle">no price</text>
  ${ticks.map(v => `<text x="${x(v)}" y="${H - B + 18}" class="tick" text-anchor="middle">${usd(v)}</text>`).join("")}
  <text x="${(L + free + W - R) / 2}" y="${H - 4}" class="axis" text-anchor="middle">$ per lesson (log scale)</text>
  <text x="14" y="${(T + H - B) / 2}" class="axis" text-anchor="middle" transform="rotate(-90 14 ${(T + H - B) / 2})">mean judge score</text>
  ${labelled.map(p => `<g><circle cx="${x(p.x)}" cy="${y(p.y)}" r="12" class="hit"><title>${esc(p.t)}: ${p.x === null ? "no price" : usd(p.x)} per lesson, judge mean ${p.y.toFixed(2)}</title></circle><circle cx="${x(p.x)}" cy="${y(p.y)}" r="5" class="dot"/><text x="${p.lx}" y="${p.ly}" class="label">${esc(p.t)}</text></g>`).join("")}
</svg><p class="note">Quality is the mean of every judge criterion from ${esc(ranked.join(" and "))} over every lesson. Cost is the mean per lesson: Token Pass is billed, Claude is the Agent SDK's figure at API prices (the founder pays a subscription), and agy reports no price.</p>`
}

function judgeSection() {
  if (!verdicts.length) return `<section><h2>Judges</h2><p class="note">Not run for this run yet.</p></section>`
  const callRows = judgeNames.flatMap(j =>
    ["score", "pair"].map(kind => {
      const vs = verdicts.filter(v => v.kind === kind && v.judge === j)
      return [esc(j), kind === "score" ? "one transcript, scored" : "two transcripts, compared", vs.length, vs.filter(v => v.verdict).length, secs(median(nums(vs.map(v => v.ms)))), vs.some(v => v.cost !== null) ? `${usd(sum(nums(vs.map(v => v.cost))))} (est.)` : "subscription, no price"]
    }),
  )
  const winner = (v: any) => (v.verdict.better === "tie" ? "tie" : v[v.verdict.better])
  const pairRows = verdicts.filter(v => v.kind === "pair").map(v => [esc(v.scenario), esc(v.judge), `A ${esc(v.A)}<br>B ${esc(v.B)}`, v.verdict ? esc(winner(v)) : `<span class="missed">unparsed${v.error ? `: ${esc(v.error)}` : ""}</span>`, `<div class="list">${esc(v.verdict?.why ?? "")}</div>`, secs(v.ms)])
  const pairs = Map.groupBy(paired, v => `${v.scenario} ${[v.A, v.B].sort().join(" vs ")}`)
  const both = [...pairs.values()].filter(vs => vs.length > 1)
  const same = both.filter(vs => new Set(vs.map(winner)).size === 1).length
  const lessonMean = (m: any, j: string) => mean(nums(scoresFor(m.teacher, m.scenario, j).map(({ me }) => mean(nums(Object.values(me?.scores ?? {}).map((x: any) => x?.score))))))
  const shared = metrics.filter(m => judgeNames.every(j => scoredLesson(m, j)))
  const gaps = nums(shared.map(m => (judgeNames.length === 2 ? Math.abs(lessonMean(m, judgeNames[0])! - lessonMean(m, judgeNames[1])!) : null)))
  const providers = [...new Set(metrics.map(m => m.provider))]
  const familyRows = judgeNames.map(j => [esc(j), ...providers.map(p => fixed(mean(nums(shared.filter(m => m.provider === p).map(m => lessonMean(m, j)))), 2))])
  const scoreRows = taught.filter(t => scoresFor(t).length).map(t => [esc(t), ...Object.keys(criteria).map(c => fixed(criterionMean(t, c))), fixed(judgeMean(t), 2), ...judgeNames.map(j => fixed(judgeMean(t, j), 2))])
  const used = ranked.length > 1 ? "both judges" : `only ${ranked[0]}, the judge that scored every lesson`
  const pairsNote = paired.length
    ? "Absolute scores can drift from one transcript to the next, so in each scenario the three teachers with the best mean score are also compared head to head by both judges, with the A and B order swapped between them. The rankings use the absolute scores, and the pairwise calls check the order at the top."
    : "The plan also had both judges compare each scenario's top three head to head. That step did not run: it needs both judges, and one judge alone would be ranking its own family's lessons against the rest."
  return (
    `<section><h2>How the judging works</h2><p class="note">Each judge (${esc(judgeNames.join(" and "))}) scores a lesson transcript on its own: each criterion from 1 to 5 with a one-line reason, the must-explain checklist, skipped steps, errors and how each side question went. Scoring each transcript alone keeps the calls linear in the number of teachers (one call per judge per lesson instead of one for each of the 36 pairs in a scenario), and every teacher meets the same rubric with the same anchors (1 poor, 3 adequate, 5 nothing a strong teacher would change). Transcripts are blind: model names are scrubbed and the judges never see which model taught. Rankings, the headline judge mean and the chart use ${esc(used)}, so every teacher is measured by the same judges. ${partial.map(j => `${esc(j)} scored ${coverage(j)} of ${metrics.length} lessons before it stopped, so its scores are a second opinion only: they show in their own columns, and the family table compares the judges on the ${shared.length} lessons both scored.`).join(" ")} ${pairsNote} One judge is a Claude model and the other a Gemini model, so each could favour its own family; the family table shows the mean each judge gives each provider's teachers.</p></section>` +
    table("Judges: calls", `On the ${shared.length} lessons both judges scored, their overall scores differ by ${fixed(mean(gaps), 2)} on average (largest ${fixed(gaps.length ? Math.max(...gaps) : null, 2)}).`, ["judge", "call", "made", "parsed", "median time", "cost"], callRows) +
    table("Judges: mean score each judge gives each provider", `Only the ${shared.length} lessons both judges scored.`, ["judge", ...providers.map(p => `${p === "api" ? "Token Pass" : p} (${shared.filter(m => m.provider === p).length})`)], familyRows) +
    table(`Judges: scores per criterion (1 to 5, mean over ${ranked.join(" and ")})`, "", ["teacher", ...Object.keys(criteria), "mean", ...judgeNames.map(judgeLabel)], scoreRows) +
    (pairRows.length ? table("Judges: head to head among each scenario's top three", `The two judges picked the same winner in ${same} of ${both.length} pairs.`, ["scenario", "judge", "order", "better", "why", "time"], pairRows) : "")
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
  if (e.role === "reading") return `<div dir="auto" class="msg tool"><b>read</b>${(e.last ?? e.page) > e.page ? `pages ${e.page}-${e.last}` : `page ${e.page}`}</div>`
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
.muted { color: var(--muted); } .covered { color: var(--good); } .weak { color: var(--weak); } .missed { color: var(--bad); }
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
${table("Headline", `Effort is Skyra's default for each model, as the model picker sets it. The judge mean is ${esc(ranked.join(" and "))} over every lesson.${paired.length ? " Pairwise wins count only the head-to-head calls among each scenario's top three." : ""}`, ["teacher", "effort", "lessons", "$ / lesson", "median turn", "cards compiled first try", "re-sent cards", "pad line right", "book (oxytocin)", "judge mean", ...judgeNames.map(judgeLabel), ...(paired.length ? ["pairwise wins"] : [])], headRows)}
<section><h2>Cost against quality</h2>${chart()}</section>
${table("Ranking per criterion", "Best first. Cost, speed and tool reliability are measured; the rest are judge means (1 to 5). Claude costs are estimates and agy has no price, so it is left out of the cost row.", ["criterion", ...taught.map((_, i) => `${i + 1}`)], briefRanks)}
${table("Ranking per judge criterion", `Best first, mean over ${esc(ranked.join(" and "))} and every lesson where the criterion applies.`, ["criterion", ...taught.map((_, i) => `${i + 1}`)], criterionRanks)}
${table("1. Cost", "Tokens are per lesson. Input includes cached input.", ["teacher", "lessons", "total", "$ / lesson", "$ / learner turn", "input", "cached", "output", ""], costRows)}
${table("2. Speed", "Per send (a learner message or a card result). Stalls are gaps over 20 s with no event.", ["teacher", "first text", "first card or scene", "median turn", "p90 turn", "longest turn", "stalls", "longest gap"], speedRows)}
${table("3. Tool reliability", "First try: shown without a compile refusal before it in that turn. Retried: refusals followed by a shown card or scene. Broken: turns where a refusal was never fixed. Re-sent: tool calls refused because a card was already up. Text after card: turns that kept writing after the card.", ["teacher", "cards", "cards first try", "scenes", "scenes first try", "refusals", "retried", "broken", "re-sent", "text after card", "$$ blocks", "LaTeX outside $", "pad check", "tool errors (api)"], toolRows)}
${table("4. Correctness", "From the judges, who also recheck answer keys. Limn refuses a numeric card whose key disagrees with the teacher's own expect: working, so arithmetic slips show up as card refusals; a wrong setup gets through, and that is left to the judges.", ["teacher", "judged transcripts", "errors flagged", "correctness score", "numeric cards (all lessons)", "errors"], correctRows)}
${table("5. Teaching quality", "Automated columns cover all lessons; the score columns (1 to 5) come from the judges.", ["teacher", "words / turn", "longest turn", "questions / turn", "cards / turn", "lessons with a guess card", "guess card in turn 1", "words before first card", "first card turn", "card after card, no feedback", "guess first", "one idea", "learner doing", "checks", "misconception", "adapts", "feedback", "plan & recap"], teachRows)}
${table("6. Arabic (kirchhoff-ar)", "The lesson starts in English; the learner writes Egyptian Arabic and asks for Arabic. Violations count teacher text over the whole lesson.", ["teacher", "asked turn", "switched turn", "Arabic turns before", "Arabic turns after", "Arabic in \\text{}", "Arabic-Indic digits", "Arabic inside $…$", "judge"], arabicRows)}
${table("7. Books (oxytocin)", "The relevant pages are 34 and 35.", ["teacher", "pages read", "right page", "first read turn", "pages cited", "cited the right page", "read_pages errors", "judge"], bookRows)}
${table("8. Feel", "", ["teacher", "feel", "explains", "judges on feel"], feelRows)}
${explainRows.length ? table("9. Does it really explain (must-explain checklist, per judge)", "✓ covered, ~ weak, ✗ missed, one mark per judge. The points are listed under the table.", ["lesson", ...Array.from({ length: points }, (_, i) => `point ${i + 1}`), "skipped"], explainRows) + checklist() : `<section><h2>9. Does it really explain</h2><p class="note">Needs the judges.</p></section>`}
${table("10. Interrupts and side questions", "Reply words count the teacher's text after the side question in that turn.", ["teacher", "side questions", "reply words", "replies with a card", "mid-reply steers", "steer taken after", "judges", "judge score"], interruptRows)}
${table("11. Tools without being asked", "Picture scenarios: circuits, kirchhoff-ar, atp, moles-ar, fetal-circulation (scene expected; the learner never asks). ser-estar needs no picture. Stuck: a card out of tries or a learner line saying they're lost; counted when that reply shows a scene. Plan and pages only exist with a book.", ["teacher", "scene where a picture helps", "scene when stuck", "scene after a wrong guess", "first scene turn there", "scenes where none needed", "scenes in all", "plan (book)", "lessons with remember", "place notes", "next lesson", "judge timing"], unpromptedRows)}
${table("Per scenario", "", ["scenario", ...taught], perScenario)}
${judgeSection()}
<section><h2>Transcripts</h2>${transcripts()}</section>
</main></body></html>`

const file = join(runDir, "report.html")
writeFileSync(file, html)
console.log(file)
