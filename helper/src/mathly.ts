import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs"
import { dirname } from "node:path"

export type Problem = "signed_out" | "denied" | "offline" | "unknown"
export type Bound = { kind: "lesson" | "unit" | "course"; key?: string; course?: string; unit?: string; title: string; courseTitle?: string; subject?: string }

type Saved = { origin: string; clientId: string; tokenUrl: string; access: string; refresh: string | null; expires: number }
type Tokens = Pick<Saved, "access" | "refresh" | "expires">
type Lesson = { key: string; title: string | null; summary: string | null }
type Unit = { name: string | null; lessons: Lesson[] }

const scope = "mcp:read offline_access"
const signInLimit = 300_000
const cacheLife = 600_000

export class MathlyError extends Error {
  constructor(
    readonly problem: Problem,
    message: string,
  ) {
    super(message)
  }
}

export const mathlyOrigin = (env = process.env) => (env.SKYRA_MATHLY || "https://en.mathly.obayy.dev").replace(/\/+$/, "")

const base64url = (bytes: Uint8Array) => Buffer.from(bytes).toString("base64url")
const random = (size: number) => base64url(crypto.getRandomValues(new Uint8Array(size)))
const challenge = async (verifier: string) => base64url(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))))

const page = (text: string) =>
  `<!doctype html><meta charset="utf-8"><title>Skyra</title><body style="background:#000;color:#f5f5f5;font:16px system-ui,sans-serif;display:grid;place-items:center;height:90vh"><p>${Bun.escapeHTML(text)}</p></body>`

async function reach(url: string, init?: RequestInit) {
  try {
    return await fetch(url, { ...init, signal: AbortSignal.timeout(30_000) })
  } catch (error) {
    throw new MathlyError("offline", `${url}: ${(error as Error).message}`)
  }
}

async function json(url: string, init?: RequestInit) {
  const response = await reach(url, init)
  if (!response.ok) throw new MathlyError("unknown", `${url} answered ${response.status}`)
  return response.json() as Promise<any>
}

async function rpcResult(response: Response) {
  const body = response.headers.get("content-type")?.includes("text/event-stream")
    ? JSON.parse((await response.text()).split("\n").findLast(line => line.startsWith("data:"))?.slice(5) ?? "{}")
    : await response.json()
  if (!body?.result) throw new MathlyError("unknown", `mcp error ${JSON.stringify(body?.error ?? body).slice(0, 200)}`)
  return body.result
}

export class Mathly {
  private refreshing: Promise<Saved> | null = null
  private signing: AbortController | null = null
  private cache = new Map<string, { at: number; text: string }>()

  constructor(
    readonly file: string,
    readonly origin = mathlyOrigin(),
  ) {}

  get resource() {
    return `${this.origin}/api/mcp`
  }

  private saved(): Saved | null {
    try {
      const saved = JSON.parse(readFileSync(this.file, "utf8"))
      return saved?.origin === this.origin && typeof saved.access === "string" && typeof saved.clientId === "string" && typeof saved.tokenUrl === "string" ? saved : null
    } catch {
      return null
    }
  }

  signedIn() {
    return !!this.saved()
  }

  private save(saved: Saved) {
    mkdirSync(dirname(this.file), { recursive: true })
    const temp = `${this.file}.${process.pid}.tmp`
    writeFileSync(temp, JSON.stringify(saved), { mode: 0o600 })
    renameSync(temp, this.file)
  }

  private forget() {
    rmSync(this.file, { force: true })
    this.cache.clear()
  }

  signOut() {
    this.signing?.abort()
    this.forget()
  }

  async signIn(open: (url: string) => void, done: string) {
    this.signing?.abort()
    const stop = new AbortController()
    this.signing = stop
    const answer = Promise.withResolvers<URLSearchParams>()
    answer.promise.catch(() => {})
    const server = Bun.serve({
      hostname: "127.0.0.1",
      port: 0,
      fetch(request) {
        const url = new URL(request.url)
        if (url.pathname !== "/callback") return new Response("", { status: 404 })
        answer.resolve(url.searchParams)
        return new Response(page(done), { headers: { "content-type": "text/html; charset=utf-8" } })
      },
    })
    const timer = setTimeout(() => answer.reject(new MathlyError("signed_out", "no answer from the browser in 5 minutes")), signInLimit)
    stop.signal.addEventListener("abort", () => answer.reject(new MathlyError("signed_out", "sign in stopped")))
    try {
      const meta = await this.discover()
      const redirect = `http://127.0.0.1:${server.port}/callback`
      const client = await json(meta.registration_endpoint, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ client_name: "Skyra", redirect_uris: [redirect], grant_types: ["authorization_code", "refresh_token"], response_types: ["code"], token_endpoint_auth_method: "none", type: "native" }),
      })
      const verifier = random(32)
      const state = random(16)
      const url = new URL(meta.authorization_endpoint)
      url.search = new URLSearchParams({ response_type: "code", client_id: client.client_id, redirect_uri: redirect, scope, state, code_challenge: await challenge(verifier), code_challenge_method: "S256", resource: this.resource }).toString()
      if (stop.signal.aborted) return
      open(url.toString())
      const params = await answer.promise
      if (params.get("state") !== state) throw new MathlyError("unknown", "the browser came back with another state")
      if (params.get("error")) throw new MathlyError(params.get("error") === "access_denied" ? "denied" : "unknown", `authorize said ${params.get("error")}`)
      const tokens = await this.token(meta.token_endpoint, { grant_type: "authorization_code", code: params.get("code") ?? "", redirect_uri: redirect, client_id: client.client_id, code_verifier: verifier })
      this.save({ origin: this.origin, clientId: client.client_id, tokenUrl: meta.token_endpoint, ...tokens })
      this.cache.clear()
    } finally {
      clearTimeout(timer)
      server.stop()
      if (this.signing === stop) this.signing = null
    }
  }

  private async discover() {
    const resource = await json(`${this.origin}/.well-known/oauth-protected-resource/api/mcp`)
    const issuer = new URL(resource.authorization_servers?.[0] ?? this.origin)
    return json(`${issuer.origin}/.well-known/oauth-authorization-server${issuer.pathname.replace(/\/$/, "")}`)
  }

  private async token(url: string, form: Record<string, string>): Promise<Tokens> {
    const response = await reach(url, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ ...form, resource: this.resource }) })
    const body: any = await response.json().catch(() => ({}))
    if (!response.ok || typeof body.access_token !== "string") {
      throw new MathlyError(body.error === "invalid_grant" || body.error === "invalid_client" ? "signed_out" : "unknown", `token endpoint answered ${response.status} ${body.error ?? ""}`)
    }
    return { access: body.access_token, refresh: typeof body.refresh_token === "string" ? body.refresh_token : null, expires: Date.now() + (Number(body.expires_in) || 3600) * 1000 }
  }

  private refresh(stale: Saved) {
    this.refreshing ??= this.renew(stale).finally(() => (this.refreshing = null))
    return this.refreshing
  }

  private async renew(stale: Saved) {
    const latest = this.saved()
    if (!latest) throw new MathlyError("signed_out", "signed out while refreshing")
    if (latest.access !== stale.access) return latest
    if (!latest.refresh) {
      this.forget()
      throw new MathlyError("signed_out", "the access token ran out and there is no refresh token")
    }
    try {
      const tokens = await this.token(latest.tokenUrl, { grant_type: "refresh_token", refresh_token: latest.refresh, client_id: latest.clientId })
      const next = { ...latest, ...tokens, refresh: tokens.refresh ?? latest.refresh }
      this.save(next)
      return next
    } catch (error) {
      if ((error as MathlyError).problem === "signed_out") this.forget()
      throw error
    }
  }

  private post(saved: Saved, name: string, args: object) {
    return reach(this.resource, {
      method: "POST",
      headers: { authorization: `Bearer ${saved.access}`, "content-type": "application/json", accept: "application/json, text/event-stream" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }),
    })
  }

  async call(name: string, args: object): Promise<{ text: string; isError: boolean }> {
    let saved = this.saved()
    if (!saved) throw new MathlyError("signed_out", "not signed in to Mathly")
    if (saved.expires - Date.now() < 60_000) saved = await this.refresh(saved)
    let response = await this.post(saved, name, args)
    if (response.status === 401) response = await this.post(await this.refresh(saved), name, args)
    if (response.status === 401 || response.status === 403) {
      this.forget()
      throw new MathlyError(response.status === 403 ? "denied" : "signed_out", `mathly answered ${response.status}`)
    }
    if (!response.ok) throw new MathlyError("unknown", `mathly answered ${response.status}`)
    const result = await rpcResult(response)
    const text = (result.content ?? []).filter((part: any) => part.type === "text").map((part: any) => part.text).join("\n")
    return { text, isError: !!result.isError }
  }

  async catalog(course?: string) {
    const { text, isError } = await this.call("browse_catalog", course ? { course } : {})
    if (isError) throw new MathlyError("unknown", text)
    return JSON.parse(text)
  }

  async material(bound: Bound) {
    const id = JSON.stringify(bound)
    const kept = this.cache.get(id)
    if (kept && Date.now() - kept.at < cacheLife) return kept.text
    const text = await this.fetchMaterial(bound)
    this.cache.set(id, { at: Date.now(), text })
    return text
  }

  async following(bound: Bound): Promise<Bound | null> {
    if (bound.kind === "course" || !bound.course) return null
    const { units } = await this.catalog(bound.course)
    const base = { course: bound.course, courseTitle: bound.courseTitle, subject: bound.subject }
    if (bound.kind === "unit") {
      const at = units.findIndex((unit: Unit) => unit.name === bound.unit)
      const next: Unit | undefined = at < 0 ? undefined : units[at + 1]
      return next?.name ? { kind: "unit", unit: next.name, title: next.name, ...base } : null
    }
    const lessons: Lesson[] = units.flatMap((unit: Unit) => unit.lessons)
    const at = lessons.findIndex(lesson => lesson.key === bound.key)
    const next = at < 0 ? undefined : lessons[at + 1]
    return next ? { kind: "lesson", key: next.key, title: next.title ?? next.key, ...base } : null
  }

  private async fetchMaterial(bound: Bound) {
    if (bound.kind === "lesson") {
      const { text, isError } = await this.call("get_lesson", { key: bound.key ?? "" })
      if (isError) throw new MathlyError("unknown", text)
      return text
    }
    const { units } = await this.catalog(bound.course)
    const wanted: Unit[] = bound.kind === "unit" ? units.filter((unit: Unit) => unit.name === bound.unit) : units
    if (!wanted.length) throw new MathlyError("unknown", `no unit "${bound.unit}" in course ${bound.course}`)
    return outline(wanted, bound.kind === "course")
  }
}

const lessonLine = (lesson: Lesson) => `- ${lesson.key}: ${lesson.title ?? lesson.key}${lesson.summary ? `. ${lesson.summary}` : ""}`

const outline = (units: Unit[], named: boolean) =>
  units.map(unit => [...(named ? [unit.name ?? "Other lessons"] : []), ...unit.lessons.map(lessonLine)].join("\n")).join("\n\n")

export function boundFrom(value: unknown): Bound | null {
  try {
    const bound = typeof value === "string" ? JSON.parse(value) : value
    if (typeof bound?.title !== "string") return null
    if (bound.kind === "lesson" && typeof bound.key === "string") return bound
    if (bound.kind === "course" && typeof bound.course === "string") return bound
    if (bound.kind === "unit" && typeof bound.course === "string" && typeof bound.unit === "string") return bound
    return null
  } catch {
    return null
  }
}

export function slidesFrom(text?: string) {
  const range = /^\s*(\d+)\s*-\s*(\d+)\s*$/.exec(text ?? "")
  if (range) return { from: Number(range[1]), to: Number(range[2]) }
  const ids = (text ?? "").split(",").map(id => id.trim()).filter(Boolean)
  return ids.length ? ids : undefined
}
