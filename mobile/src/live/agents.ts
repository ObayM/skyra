import type { AgentId, Agents, Choice } from "../../../helper/src/wire.ts"

const ids: AgentId[] = ["claude", "codex", "agy", "api"]
const names: Record<AgentId, string> = { claude: "Claude", codex: "Codex", agy: "Gemini", api: "API" }
const efforts = ["none", "minimal", "low", "medium", "high", "xhigh", "max"]
const usual: Choice = { provider: "claude", model: "sonnet", effort: "low" }

function effortFor(levels: string[], wanted: string) {
  if (!levels.length) return ""
  if (levels.includes(wanted)) return wanted
  const distance = (level: string) => Math.abs(efforts.indexOf(level) - efforts.indexOf(wanted))
  return levels.reduce((best, level) => (distance(level) < distance(best) ? level : best))
}

export function choiceFor(agents: Agents | null, { provider, model, effort }: Choice): Choice {
  const models = agents?.[provider]?.models ?? []
  const known = models.find(({ id }) => id === model) ?? (provider === "claude" ? models.find(({ id }) => id === "sonnet") : undefined) ?? models[0]
  if (!known) return { provider, model, effort: effort || "low" }
  return { provider, model: known.id, effort: effortFor(known.efforts, effort || known.defaultEffort || "low") }
}

export function startingChoice(agents: Agents | null, wanted = usual): Choice {
  const ready = ids.filter(id => agents?.[id]?.status === "ready")
  if (!ready.length || ready.includes(wanted.provider)) return choiceFor(agents, wanted)
  return choiceFor(agents, { provider: ready[0], model: "", effort: "low" })
}

export const agentName = (provider: AgentId) => names[provider]

export function modelName(agents: Agents | null, { provider, model }: Choice) {
  const known = agents?.[provider]?.models.find(({ id }) => id === model)
  return known?.name ?? (model ? model[0].toUpperCase() + model.slice(1) : names[provider])
}
