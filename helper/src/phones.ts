import { createHmac, timingSafeEqual } from "node:crypto"
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs"
import { hostname } from "node:os"
import { join } from "node:path"
import { pathOf, qrOf } from "./qr.ts"

export type Phone = { device: string; name: string; key: string; at: string; apiKey?: "asked" | "kept" }
export type Problem = "signed_out" | "offline" | "server" | "unsafe"
export type News = { state: "code"; path: string; size: number } | { state: "paired"; name: string } | { state: "failed"; problem: Problem } | { phones: Phone[] }

export type Host = { publicKey: string; secretKey: string; phones: Phone[] }

const pollEvery = 2_000

export class PhoneError extends Error {
  constructor(readonly problem: Problem) {
    super(problem)
  }
}

const problemOf = (error: unknown) => (error instanceof PhoneError ? error.problem : "server")
const base64url = (bytes: Uint8Array) => Buffer.from(bytes).toString("base64url")

async function freshHost(): Promise<Host> {
  const pair = (await crypto.subtle.generateKey("X25519", true, ["deriveBits"])) as CryptoKeyPair
  const { x, d } = await crypto.subtle.exportKey("jwk", pair.privateKey)
  return { publicKey: x!, secretKey: d!, phones: [] }
}

export function readHost(dir: string): Host | null {
  try {
    const host = JSON.parse(readFileSync(join(dir, "host.json"), "utf8"))
    return typeof host?.publicKey === "string" && typeof host.secretKey === "string" && Array.isArray(host.phones) ? host : null
  } catch {
    return null
  }
}

export function saveHost(dir: string, host: Host) {
  mkdirSync(dir, { recursive: true })
  const file = join(dir, "host.json")
  const temp = `${file}.${process.pid}.tmp`
  writeFileSync(temp, JSON.stringify(host), { mode: 0o600 })
  renameSync(temp, file)
}

export function markKey(dir: string, device: string, apiKey: "asked" | "kept") {
  const host = readHost(dir)
  if (host) saveHost(dir, { ...host, phones: host.phones.map(phone => (phone.device === device ? { ...phone, apiKey } : phone)) })
}

export function readToken(dir: string): string | null {
  try {
    const { token } = JSON.parse(readFileSync(join(dir, "account.json"), "utf8"))
    return typeof token === "string" && token ? token : null
  } catch {
    return null
  }
}

export function linkOf(parts: { code: string; host: string; key: string; secret: string; name: string }) {
  return `skyra://pair?${Object.entries(parts).map(([key, value]) => `${key}=${encodeURIComponent(value)}`).join("&")}`
}

export function proven(secret: string, key: string, proof: string) {
  const expected = createHmac("sha256", Buffer.from(secret, "base64url")).update(Buffer.from(key, "base64url")).digest()
  const given = Buffer.from(proof, "base64url")
  return given.length === expected.length && timingSafeEqual(given, expected)
}

export class Phones {
  private pairing: AbortController | null = null

  constructor(
    readonly dir: string,
    readonly server = process.env.SKYRA_SERVER || "https://skyra.obayy.dev",
    readonly poll = pollEvery,
    readonly draw = qrOf,
  ) {}

  private saved() {
    return readHost(this.dir)
  }

  private save(host: Host) {
    saveHost(this.dir, host)
  }

  private token() {
    const token = readToken(this.dir)
    if (!token) throw new PhoneError("signed_out")
    return token
  }

  private async ask(method: "GET" | "POST", path: string, body?: object, stop?: AbortSignal): Promise<any> {
    const limit = AbortSignal.timeout(15_000)
    const response = await fetch(this.server + path, {
      method,
      headers: { authorization: `Bearer ${this.token()}`, "content-type": "application/json" },
      body: body && JSON.stringify(body),
      signal: stop ? AbortSignal.any([stop, limit]) : limit,
    }).catch(error => {
      throw error instanceof PhoneError ? error : new PhoneError("offline")
    })
    if (response.status === 401) throw new PhoneError("signed_out")
    if (!response.ok) throw new PhoneError("server")
    return response.json()
  }

  async answer(msg: { op?: string; device?: string }, tell: (news: News) => void) {
    if (msg.op === "stop") return this.stop()
    if (msg.op === "pair") await this.pair(tell)
    if (msg.op === "remove" && msg.device) await this.remove(msg.device).catch(error => tell({ state: "failed", problem: problemOf(error) }))
    if (msg.op === "key" && msg.device) markKey(this.dir, msg.device, "asked")
    tell({ phones: await this.list().catch(() => this.saved()?.phones ?? []) })
  }

  async list(): Promise<Phone[]> {
    const host = this.saved()
    if (!host?.phones.length) return []
    const { computers } = await this.ask("GET", "/v1/me")
    const here = new Set(computers.map((device: { id: string }) => device.id))
    const phones = host.phones.filter(phone => here.has(phone.device))
    if (phones.length < host.phones.length) this.save({ ...host, phones })
    return phones
  }

  async remove(device: string) {
    const host = this.saved()
    if (!host?.phones.some(phone => phone.device === device)) return
    await this.signOut(device)
    this.save({ ...host, phones: host.phones.filter(phone => phone.device !== device) })
  }

  private async signOut(device: string) {
    await this.ask("POST", "/v1/signout", { device }).catch(error => {
      if (error.problem !== "server") throw error
    })
  }

  stop() {
    this.pairing?.abort()
    this.pairing = null
  }

  async pair(tell: (news: News) => void) {
    this.stop()
    const stop = new AbortController()
    this.pairing = stop
    const heard = (news: News) => stop.signal.aborted || tell(news)
    try {
      while (!stop.signal.aborted) {
        const phone = await this.offer(heard, stop.signal)
        if (phone) return heard({ state: "paired", name: phone.name })
      }
    } catch (error) {
      heard({ state: "failed", problem: problemOf(error) })
    }
  }

  private async offer(tell: (news: News) => void, stop: AbortSignal): Promise<Phone | null> {
    const host = this.saved() ?? (await freshHost())
    this.save(host)
    const { id, code, device } = await this.ask("POST", "/v1/pair", {}, stop)
    const secret = base64url(crypto.getRandomValues(new Uint8Array(32)))
    const drawn = this.draw(linkOf({ code, host: device, key: host.publicKey, secret, name: hostname().slice(0, 40) }))
    tell({ state: "code", path: pathOf(drawn), size: drawn.length })
    const claim = await this.claimed(id, stop)
    if (!claim) return null
    if (!proven(secret, claim.key, claim.proof)) {
      await this.signOut(claim.device)
      throw new PhoneError("unsafe")
    }
    const phone = { device: claim.device, name: claim.name, key: claim.key, at: new Date().toISOString() }
    const now = this.saved() ?? host
    this.save({ ...now, phones: [...now.phones.filter(known => known.device !== phone.device), phone] })
    return phone
  }

  private async claimed(id: string, stop: AbortSignal) {
    while (!stop.aborted) {
      await Bun.sleep(this.poll)
      if (stop.aborted) return null
      const answer = await this.ask("GET", `/v1/pair/${id}`, undefined, stop).catch(error => {
        if (error.problem !== "offline") throw error
      })
      if (answer?.state === "claimed") return answer as { device: string; name: string; key: string; proof: string }
      if (answer?.state === "expired") return null
    }
    return null
  }
}
