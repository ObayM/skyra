import { readFileSync } from "node:fs"

export type ApiConfig = { preset: string; baseUrl: string; key: string }

export function readApiConfig(file: string): ApiConfig | null {
  try {
    const saved = JSON.parse(readFileSync(file, "utf8"))
    const preset = typeof saved?.preset === "string" ? saved.preset : "custom"
    const baseUrl = typeof saved?.baseUrl === "string" ? saved.baseUrl.trim().replace(/\/+$/, "") : ""
    const key = typeof saved?.key === "string" ? saved.key.trim() : ""
    return baseUrl && (key || preset === "local") ? { preset, baseUrl, key } : null
  } catch {
    return null
  }
}
