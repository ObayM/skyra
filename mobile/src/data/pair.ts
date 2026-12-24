export type Crypto = {
  keyPair(): { publicKey: Uint8Array; secretKey: Uint8Array }
  hmacSha256(key: Uint8Array, message: Uint8Array): Promise<Uint8Array>
}
export type Link = { code: string; host: string; key: string; secret: string; name: string }
export type Reason = "notSkyra" | "incomplete" | "malformed" | "expired" | "tooMany" | "offline" | "server"
export type Refused = { refused: Reason }
export type Paired = { token: string; email: string; device: string; host: string; hostKey: Uint8Array; publicKey: Uint8Array; secretKey: Uint8Array }
type Options = { link: Link; name: string; server: string; crypto: Crypto; fetch: typeof fetch; token?: string }

const start = "skyra://pair?"
const forms = { code: /^[\w-]{22}$/, host: /^[0-9a-f]{16}$/, key: /^[\w-]{43}$/, secret: /^[\w-]{43}$/ }
const refusals: Record<string, Reason> = { expired: "expired", too_many: "tooMany" }

export const encoded = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")
const decoded = (text: string) => Uint8Array.from(atob(text.replace(/-/g, "+").replace(/_/g, "/") + "="), letter => letter.charCodeAt(0))

function partsOf(query: string) {
  return Object.fromEntries(query.split("&").map(part => {
    const at = part.indexOf("=")
    return at < 0 ? [part, ""] : [part.slice(0, at), decodeURIComponent(part.slice(at + 1))]
  }))
}

export function readLink(text: string): Link | Refused {
  const trimmed = text.trim()
  if (!trimmed.startsWith(start)) return { refused: "notSkyra" }
  try {
    const { code, host, key, secret, name = "" } = partsOf(trimmed.slice(start.length))
    const link = { code, host, key, secret, name }
    const needed = Object.keys(forms) as (keyof typeof forms)[]
    if (needed.some(part => !link[part])) return { refused: "incomplete" }
    return needed.every(part => forms[part].test(link[part])) ? link : { refused: "malformed" }
  } catch {
    return { refused: "malformed" }
  }
}

export async function pair({ link, name, server, crypto, fetch, token }: Options): Promise<Paired | Refused> {
  const { publicKey, secretKey } = crypto.keyPair()
  const proof = await crypto.hmacSha256(decoded(link.secret), publicKey)
  const response = await fetch(`${server}/v1/pair/claim`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify({ code: link.code, name, key: encoded(publicKey), proof: encoded(proof) }),
  }).catch(() => null)
  if (!response) return { refused: "offline" }
  const answer = await response.json().catch(() => null)
  if (!response.ok) return { refused: refusals[answer?.error] ?? "server" }
  if (![answer?.token, answer?.email, answer?.device].every(value => typeof value === "string")) return { refused: "server" }
  return { token: answer.token, email: answer.email, device: answer.device, host: link.host, hostKey: decoded(link.key), publicKey, secretKey }
}
