export type Kind = "no_codex" | "no_agy" | "signed_out" | "limit" | "offline" | "images" | "unknown"

const offline = /connection error|connection refused|connection reset|ENOTFOUND|ECONNREFUSED|ECONNRESET|ETIMEDOUT|EAI_AGAIN|fetch failed|socket hang up|unable to connect|network is unreachable|dns error|no such host|error sending request|stream disconnected/i

const codexLimits = ["usageLimitExceeded", "rateLimitExceeded", "apiKeySpendLimitExceeded", "projectSpendLimitExceeded", "organizationSpendLimitExceeded"]
const codexTransport = ["httpConnectionFailed", "responseStreamConnectionFailed", "responseStreamDisconnected"]

function codexCode(info: unknown) {
  if (typeof info === "string") return { code: info, status: null }
  if (!info || typeof info !== "object") return { code: null, status: null }
  const [code, detail] = Object.entries(info)[0] ?? []
  return { code: code ?? null, status: (detail as any)?.httpStatusCode ?? null }
}

export function codexKind(info: unknown, message = ""): Kind {
  const { code, status } = codexCode(info)
  if (code === "unauthorized" || status === 401) return "signed_out"
  if ((code && codexLimits.includes(code)) || status === 429) return "limit"
  if (code && codexTransport.includes(code) && !status) return "offline"
  if (/not logged in|codex login|unauthorized|401 Unauthorized/i.test(message)) return "signed_out"
  if (offline.test(message)) return "offline"
  return "unknown"
}

export function codexResetsAt(limits: any) {
  const windows = [limits?.primary, limits?.secondary].filter(w => w && Number.isFinite(w.resetsAt))
  const full = windows.filter(w => w.usedPercent >= 100)
  const pick = (full.length ? full : windows).sort((a, b) => b.resetsAt - a.resetsAt)[0]
  return pick ? new Date(pick.resetsAt * 1000).toISOString() : null
}

export function agyKind(text: string, code?: number | null): Kind {
  if (code === -32000 || /authentication required|not logged into antigravity|no browser is available|UNAUTHENTICATED|Error 401|\(code 401\)/i.test(text)) return "signed_out"
  if (/QUOTA_EXHAUSTED|RESOURCE_EXHAUSTED|[Qq]uota reached|Error 429|\(code 429\)/.test(text)) return "limit"
  if (offline.test(text)) return "offline"
  return "unknown"
}

const durationMs: Record<string, number> = { ns: 1e-6, us: 1e-3, "µs": 1e-3, ms: 1, s: 1e3, m: 6e4, h: 36e5 }
const duration = "((?:\\d+(?:\\.\\d+)?(?:ns|us|µs|ms|h|m|s))+)"

export function agyResetsAt(text: string, now = Date.now()) {
  const stamp = /\bquotaResetTimeStamp:([^\s\],]+)/.exec(text)?.[1]
  if (stamp && !Number.isNaN(Date.parse(stamp))) return new Date(stamp).toISOString()
  const delay = [`\\bquotaResetDelay:${duration}`, `\\bretryDelay:${duration}`, `\\bResets in ${duration}`].map(p => new RegExp(p).exec(text)?.[1]).find(Boolean)
  if (!delay) return null
  let ms = 0
  for (const [, amount, unit] of delay.matchAll(/(\d+(?:\.\d+)?)(ns|us|µs|ms|h|m|s)/g)) ms += Number(amount) * durationMs[unit]
  return ms > 0 ? new Date(now + ms).toISOString() : null
}

export function apiKind(status: number | null, text = ""): Kind {
  if (status === 401 || status === 403) return "signed_out"
  if (status === 402 || status === 429 || /credit|quota|insufficient.{0,20}(funds|balance)|billing/i.test(text)) return "limit"
  if (status === null && offline.test(text)) return "offline"
  return "unknown"
}
