import { readFileSync } from "node:fs"
import { join } from "node:path"
import type { AgentId, Agents, AgentState, Model } from "./wire.ts"

const ids: AgentId[] = ["claude", "codex", "agy", "api"]

function savedModels(dir: string): Partial<Record<AgentId, Model[]>> {
  try {
    return JSON.parse(readFileSync(join(dir, "models.json"), "utf8")) ?? {}
  } catch {
    return {}
  }
}

export function agentsAtFirst(dir: string): Agents {
  const models = savedModels(dir)
  const unchecked = (id: AgentId): AgentState => ({ status: "checking", version: null, models: models[id] ?? [] })
  return Object.fromEntries(ids.map(id => [id, unchecked(id)])) as Agents
}

const statusOf = (provider: any) => (provider.path === null ? "missing" : provider.signedIn ? "ready" : "signed_out")

export function greeted(agents: Agents, providers: any[]): Agents {
  const next = { ...agents }
  for (const provider of providers) {
    const id = provider.id as AgentId
    next[id] = { status: statusOf(provider), version: provider.version, ...(provider.problem ? { problem: provider.problem } : {}), models: agents[id].models }
  }
  return next
}
