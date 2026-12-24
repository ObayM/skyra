import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs"
import { dirname } from "node:path"
import { Mathly, MathlyError, type Craft, type Vault } from "./mathly.ts"

const signInLimit = 300_000

export const mathlyOrigin = (env = process.env) => (env.SKYRA_MATHLY || "https://en.mathly.obayy.dev").replace(/\/+$/, "")

const base64url = (bytes: Uint8Array) => Buffer.from(bytes).toString("base64url")

export const craft: Craft = {
  random: size => base64url(crypto.getRandomValues(new Uint8Array(size))),
  challenge: async verifier => base64url(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)))),
}

export const vaultAt = (file: string): Vault => ({
  read() {
    try {
      return readFileSync(file, "utf8")
    } catch {
      return null
    }
  },
  write(text) {
    mkdirSync(dirname(file), { recursive: true })
    const temp = `${file}.${process.pid}.tmp`
    writeFileSync(temp, text, { mode: 0o600 })
    renameSync(temp, file)
  },
  clear: () => rmSync(file, { force: true }),
})

const page = (text: string) =>
  `<!doctype html><meta charset="utf-8"><title>Skyra</title><body style="background:#000;color:#f5f5f5;font:16px system-ui,sans-serif;display:grid;place-items:center;height:90vh"><p>${Bun.escapeHTML(text)}</p></body>`

export class DeskMathly extends Mathly {
  private signing: AbortController | null = null

  constructor(
    readonly file: string,
    origin = mathlyOrigin(),
  ) {
    super(origin, vaultAt(file), craft)
  }

  override signOut() {
    this.signing?.abort()
    super.signOut()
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
      const pending = await this.begin(`http://127.0.0.1:${server.port}/callback`)
      if (stop.signal.aborted) return
      open(pending.url)
      await this.finish(pending, await answer.promise)
    } finally {
      clearTimeout(timer)
      server.stop()
      if (this.signing === stop) this.signing = null
    }
  }
}
