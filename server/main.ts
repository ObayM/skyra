import { Database } from "bun:sqlite"
import { createHash, createHmac, randomBytes, randomInt, randomUUID, timingSafeEqual } from "node:crypto"

export type Mailer = (to: string, code: string) => Promise<void>
type Options = { db: string; secret: string; mail: Mailer; port?: number; now?: () => number; newCode?: () => string }

const minute = 60_000
const hour = 60 * minute
const codeLife = 10 * minute
const triesPerCode = 5
const codesPerEmail = 5
const codesPerAddress = 20

const sha256 = (text: string) => createHash("sha256").update(text).digest("hex")
const reply = (body: object, status = 200) => Response.json(body, { status })
const problem = (error: string, status: number) => reply({ error }, status)
const emailOf = (value: unknown) => (typeof value === "string" ? value.trim().toLowerCase() : "")
const looksLikeEmail = (email: string) => email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)

const randomCode = () => String(randomInt(0, 1_000_000)).padStart(6, "0")

export function serve({ db: path, secret, mail, port = 8787, now = Date.now, newCode = randomCode }: Options) {
  const db = new Database(path, { create: true, strict: true })
  db.run("pragma journal_mode = wal")
  db.run("create table if not exists accounts (id text primary key, email text unique not null, created integer not null)")
  db.run("create table if not exists codes (email text primary key, hash text not null, expires integer not null, tries integer not null)")
  db.run("create table if not exists tokens (hash text primary key, account text not null, device text not null, created integer not null, used integer not null)")
  db.run("create table if not exists sends (key text not null, at integer not null)")

  const codeHash = (email: string, code: string) => createHmac("sha256", secret).update(`${email}:${code}`).digest("hex")
  const sentSince = (key: string) => (db.query("select count(*) as n from sends where key = ? and at > ?").get(key, now() - hour) as { n: number }).n

  async function sendCode(request: Request, address: string) {
    const email = emailOf((await request.json().catch(() => ({})))?.email)
    if (!looksLikeEmail(email)) return problem("bad_email", 400)
    if (sentSince(`email:${email}`) >= codesPerEmail || sentSince(`address:${address}`) >= codesPerAddress) return problem("too_many", 429)
    const code = newCode()
    db.run("insert or replace into codes values (?, ?, ?, 0)", [email, codeHash(email, code), now() + codeLife])
    db.run("insert into sends values (?, ?), (?, ?)", [`email:${email}`, now(), `address:${address}`, now()])
    db.run("delete from sends where at < ?", [now() - hour])
    try {
      await mail(email, code)
    } catch (error) {
      console.error("mail failed", (error as Error).message)
      return problem("mail", 502)
    }
    return reply({})
  }

  async function verify(request: Request) {
    const body = await request.json().catch(() => ({}))
    const email = emailOf(body?.email)
    const code = typeof body?.code === "string" ? body.code.trim() : ""
    const device = typeof body?.device === "string" && body.device.trim() ? body.device.trim().slice(0, 100) : "Computer"
    const saved = db.query("select hash, expires, tries from codes where email = ?").get(email) as { hash: string; expires: number; tries: number } | null
    if (!saved || saved.expires < now() || saved.tries >= triesPerCode) return problem("expired", 400)
    if (!timingSafeEqual(Buffer.from(saved.hash), Buffer.from(codeHash(email, code)))) {
      db.run("update codes set tries = tries + 1 where email = ?", [email])
      return problem(saved.tries + 1 >= triesPerCode ? "expired" : "wrong_code", 400)
    }
    db.run("delete from codes where email = ?", [email])
    db.run("insert or ignore into accounts values (?, ?, ?)", [randomUUID(), email, now()])
    const { id } = db.query("select id from accounts where email = ?").get(email) as { id: string }
    const token = randomBytes(32).toString("base64url")
    db.run("insert into tokens values (?, ?, ?, ?, ?)", [sha256(token), id, device, now(), now()])
    return reply({ token, email })
  }

  function signedIn(request: Request) {
    const token = request.headers.get("authorization")?.match(/^Bearer (\S+)$/)?.[1]
    if (!token) return null
    const hash = sha256(token)
    const found = db.query("select accounts.id as id, accounts.email as email from tokens join accounts on accounts.id = tokens.account where tokens.hash = ?").get(hash) as { id: string; email: string } | null
    if (found) db.run("update tokens set used = ? where hash = ?", [now(), hash])
    return found && { ...found, hash }
  }

  function me(request: Request) {
    const account = signedIn(request)
    if (!account) return problem("signed_out", 401)
    const computers = db.query("select hash, device, created, used from tokens where account = ? order by created").all(account.id) as { hash: string; device: string; created: number; used: number }[]
    return reply({ email: account.email, computers: computers.map(({ hash, ...computer }) => ({ ...computer, current: hash === account.hash })) })
  }

  function signOut(request: Request) {
    const account = signedIn(request)
    if (!account) return problem("signed_out", 401)
    db.run("delete from tokens where hash = ?", [account.hash])
    return reply({})
  }

  const server = Bun.serve({
    port,
    async fetch(request, server) {
      const direct = server.requestIP(request)?.address ?? ""
      const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
      const address = (direct === "127.0.0.1" || direct === "::1" || direct === "::ffff:127.0.0.1") && forwarded ? forwarded : direct
      const { pathname } = new URL(request.url)
      const route = `${request.method} ${pathname}`
      if (route === "POST /v1/code") return sendCode(request, address)
      if (route === "POST /v1/verify") return verify(request)
      if (route === "GET /v1/me") return me(request)
      if (route === "POST /v1/signout") return signOut(request)
      return problem("not_found", 404)
    },
  })
  return { server, db }
}

export const resend = (key: string, from: string): Mailer => async (to, code) => {
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: JSON.stringify({
      from,
      to,
      subject: `${code} is your Skyra code`,
      text: `Your Skyra code is ${code}. It works for 10 minutes.\n\nIf you did not ask to sign in to Skyra, you can ignore this email.`,
    }),
  })
  if (!response.ok) throw new Error(`resend answered ${response.status}`)
}

if (import.meta.main) {
  const { SKYRA_DB, SKYRA_SECRET, RESEND_API_KEY, SKYRA_MAIL_FROM, SKYRA_DEV, SKYRA_DEV_CODE, PORT } = process.env
  if (!SKYRA_SECRET) throw new Error("SKYRA_SECRET is not set")
  if (!RESEND_API_KEY && SKYRA_DEV !== "1") throw new Error("RESEND_API_KEY is not set")
  const mail: Mailer = RESEND_API_KEY ? resend(RESEND_API_KEY, SKYRA_MAIL_FROM ?? "Skyra <sign-in@skyra.obayy.dev>") : async (to, code) => console.log(`code for ${to}: ${code}`)
  const fixed = SKYRA_DEV === "1" && SKYRA_DEV_CODE ? () => SKYRA_DEV_CODE : undefined
  const { server } = serve({ db: SKYRA_DB ?? "skyra.db", secret: SKYRA_SECRET, mail, port: Number(PORT ?? 8787), newCode: fixed })
  console.log(`skyra server on ${server.port}`)
}
