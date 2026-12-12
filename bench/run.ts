import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs"
import { homedir } from "node:os"
import { join, resolve } from "node:path"
import { parseArgs } from "node:util"
import { runLesson } from "./lesson.ts"
import { measure } from "./metrics.ts"
import { benchRoot, pick, scenarios, teachers } from "./scenarios.ts"

const { values } = parseArgs({
  options: {
    models: { type: "string", default: "tokenpass" },
    scenarios: { type: "string", default: "all" },
    run: { type: "string" },
    parallel: { type: "string", default: "3" },
    budget: { type: "string", default: "12" },
    effort: { type: "string" },
  },
})

process.env.LIMN ??= resolve(import.meta.dir, "../../limn/dist/index.js")
if (!existsSync(process.env.LIMN)) throw new Error(`Limn not found at ${process.env.LIMN}, set LIMN to Limn's dist/index.js`)

const chosen = pick(teachers, values.models!, t => [t.group, t.provider]).map(t => (values.effort === undefined ? t : { ...t, effort: values.effort }))
const lessons = pick(scenarios, values.scenarios!).flatMap(s => chosen.map(t => ({ s, t })))
const runId = values.run ?? new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-")
const runDir = join(benchRoot(), runId)
mkdirSync(join(runDir, "lessons"), { recursive: true })
const budget = Number(values.budget)

function gatewayKey() {
  const file = join(homedir(), ".config/llm-keys.env")
  const line = readFileSync(file, "utf8").split("\n").find(l => /^\s*(export\s+)?AI_GATEWAY_API_KEY\s*=/.test(l))
  const key = line?.slice(line.indexOf("=") + 1).trim().replace(/^["']|["']$/g, "")
  if (!key) throw new Error(`AI_GATEWAY_API_KEY not found in ${file}`)
  return key
}

function leaks(dir: string, key: string): string[] {
  return readdirSync(dir).flatMap(name => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return leaks(path, key)
    return readFileSync(path).includes(key) ? [path] : []
  })
}

function spent(provider: string) {
  return readdirSync(join(runDir, "lessons")).reduce((sum, name) => {
    const dir = join(runDir, "lessons", name)
    if (!existsSync(join(dir, "metrics.json")) || JSON.parse(readFileSync(join(dir, "lesson.json"), "utf8")).provider !== provider) return sum
    return sum + JSON.parse(readFileSync(join(dir, "metrics.json"), "utf8")).cost.usd
  }, 0)
}

const key = chosen.some(t => t.provider === "api") ? gatewayKey() : null
const before = existsSync(join(runDir, "run.json")) ? JSON.parse(readFileSync(join(runDir, "run.json"), "utf8")) : {}
writeFileSync(join(runDir, "run.json"), JSON.stringify({ run: runId, teachers: [...new Set([...(before.teachers ?? []), ...chosen.map(t => t.id)])], scenarios: [...new Set([...(before.scenarios ?? []), ...lessons.map(l => l.s.id)])], started: before.started ?? new Date().toISOString() }, null, 1))
console.log(`run ${runId}: ${lessons.length} lessons in ${runDir}`)

const queue = [...lessons]
async function worker() {
  for (let next = queue.shift(); next; next = queue.shift()) {
    const { s, t } = next
    const dir = join(runDir, "lessons", `${s.id}--${t.id}`)
    if (existsSync(join(dir, "lesson.json"))) {
      measure(dir, s)
      continue
    }
    if (t.provider === "api" && spent("api") >= budget) {
      console.log(`skip ${s.id} ${t.id}: Token Pass budget of $${budget} reached`)
      continue
    }
    const began = Date.now()
    try {
      await runLesson(s, t, dir, key)
      const m = measure(dir, s)
      console.log(`${s.id} ${t.id}: $${m.cost.usd.toFixed(4)}, ${m.cost.sends} sends, ${m.tools.cards} cards, ${m.tools.scenes} scenes, ${Math.round((Date.now() - began) / 1000)} s${m.errors.length ? `, ${m.errors.length} errors` : ""}`)
    } catch (error) {
      console.log(`${s.id} ${t.id}: failed, ${(error as Error).message}`)
    }
    if (key && existsSync(dir)) for (const file of leaks(dir, key)) console.log(`KEY FOUND in ${file}`)
  }
}
await Promise.all(Array.from({ length: Number(values.parallel) }, worker))
console.log(`done, Token Pass $${spent("api").toFixed(4)}, Claude estimate $${spent("claude").toFixed(4)}`)
