import type { Server } from "bun"
import { Database } from "bun:sqlite"
import { createHash, createHmac, randomBytes, randomInt, randomUUID, timingSafeEqual } from "node:crypto"
import { existsSync, mkdirSync, renameSync, rmSync } from "node:fs"
import { dirname, join } from "node:path"
import { relay, type Seat } from "./relay.ts"
import { groupsOf, missingPage, skyPage, type Chat, type Star, type Subject } from "./sky.ts"

export type Mailer = (to: string, code: string) => Promise<void>
export type Google = { client: string; auth: string; exchange: (code: string, verifier: string, redirect: string) => Promise<string | null> }
type Options = { db: string; secret: string; mail: Mailer; port?: number; now?: () => number; newCode?: () => string; blobs?: string; quota?: number; google?: Google; app?: string }

const minute = 60_000
const hour = 60 * minute
const codeLife = 10 * minute
const triesPerCode = 5
const codesPerEmail = 5
const codesPerAddress = 20
const pairLife = 5 * minute
const claimsPerAddress = 20
const kinds = new Set(["chat", "message", "stroke", "typed", "star", "subject", "setting", "memory", "file", "card", "review"])
const changesPerSync = 5000
const recordSize = 1_000_000
const page = 500
const blobSize = 300 * 1024 * 1024
const syncSize = 64 * 1024 * 1024
const smallSize = 64 * 1024
const reservedNames = new Set(["api", "v1", "admin", "skyra", "www", "help", "about", "support", "settings", "download", "privacy", "terms"])

type Change = { kind: string; id: string; at: number; deleted: boolean; data: unknown }
type Kept = { at: number; device: string; deleted: number }
type Row = { kind: string; id: string; seq: number; at: number; deleted: number; data: string | null }

const sha256 = (text: string) => createHash("sha256").update(text).digest("hex")
const deviceOf = (hash: string) => hash.slice(0, 16)
const reply = (body: object, status = 200) => Response.json(body, { status })
const problem = (error: string, status: number) => reply({ error }, status)
const emailOf = (value: unknown) => (typeof value === "string" ? value.trim().toLowerCase() : "")
const looksLikeEmail = (email: string) => email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
const isKey = (value: unknown): value is string => typeof value === "string" && /^[A-Za-z0-9_-]{43}$/.test(value)
const labelOf = (value: unknown, otherwise: string) => (typeof value === "string" && value.trim().slice(0, 100)) || otherwise
const nameOf = (value: unknown) => (typeof value === "string" ? value.trim().toLowerCase() : "")
const goodName = (name: string) => /^[a-z0-9][a-z0-9_-]{2,29}$/.test(name) && !reservedNames.has(name)
const htmlPage = (html: string, status = 200) => new Response(html, { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=60", "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'" } })

function replaces(change: Change, kept: Kept, device: string) {
  if (change.kind === "review") return change.deleted && !kept.deleted
  return change.at > kept.at || (change.at === kept.at && device >= kept.device)
}

const randomCode = () => String(randomInt(0, 1_000_000)).padStart(6, "0")

export function serve({ db: path, secret, mail, port = 8787, now = Date.now, newCode = randomCode, blobs = "blobs", quota = 2 * 1024 ** 3, google, app }: Options) {
  const db = new Database(path, { create: true, strict: true })
  db.run("pragma journal_mode = wal")
  db.run("create table if not exists accounts (id text primary key, email text unique not null, created integer not null)")
  db.run("create table if not exists codes (email text primary key, hash text not null, expires integer not null, tries integer not null)")
  db.run("create table if not exists tokens (hash text primary key, account text not null, device text not null, created integer not null, used integer not null)")
  db.run("create table if not exists sends (key text not null, at integer not null)")
  db.run("create table if not exists records (account text not null, kind text not null, id text not null, seq integer not null, at integer not null, device text not null, deleted integer not null, data text, primary key (account, kind, id))")
  db.run("create index if not exists records_seq on records (account, seq)")
  db.run("create table if not exists blobs (account text not null, sha text not null, size integer not null, primary key (account, sha))")
  db.run("create index if not exists blobs_sha on blobs (sha)")
  db.run("create table if not exists profiles (account text primary key, name text unique not null, public integer not null)")
  db.run("create table if not exists pairs (device text primary key, account text not null, id text not null, hash text unique not null, expires integer not null, phone text, name text, key text, proof text)")

  const devices = relay(now)
  const codeHash = (email: string, code: string) => createHmac("sha256", secret).update(`${email}:${code}`).digest("hex")
  const sentSince = (key: string) => (db.query("select count(*) as n from sends where key = ? and at > ?").get(key, now() - hour) as { n: number }).n

  function countSent(...keys: string[]) {
    for (const key of keys) db.run("insert into sends values (?, ?)", [key, now()])
    db.run("delete from sends where at < ?", [now() - hour])
  }

  async function sendCode(request: Request, address: string) {
    const email = emailOf((await request.json().catch(() => ({})))?.email)
    if (!looksLikeEmail(email)) return problem("bad_email", 400)
    if (sentSince(`email:${email}`) >= codesPerEmail || sentSince(`address:${address}`) >= codesPerAddress) return problem("too_many", 429)
    const code = newCode()
    db.run("insert or replace into codes values (?, ?, ?, 0)", [email, codeHash(email, code), now() + codeLife])
    countSent(`email:${email}`, `address:${address}`)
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
    const device = labelOf(body?.device, "Computer")
    const saved = db.query("select hash, expires, tries from codes where email = ?").get(email) as { hash: string; expires: number; tries: number } | null
    if (!saved || saved.expires < now() || saved.tries >= triesPerCode) return problem("expired", 400)
    if (!timingSafeEqual(Buffer.from(saved.hash), Buffer.from(codeHash(email, code)))) {
      db.run("update codes set tries = tries + 1 where email = ?", [email])
      return problem(saved.tries + 1 >= triesPerCode ? "expired" : "wrong_code", 400)
    }
    db.run("delete from codes where email = ?", [email])
    return reply({ token: signInAs(email, device), email })
  }

  function signInAs(email: string, device: string) {
    db.run("insert or ignore into accounts values (?, ?, ?)", [randomUUID(), email, now()])
    const { id } = db.query("select id from accounts where email = ?").get(email) as { id: string }
    const token = randomBytes(32).toString("base64url")
    db.run("insert into tokens values (?, ?, ?, ?, ?)", [sha256(token), id, device, now(), now()])
    return token
  }

  async function withGoogle(request: Request) {
    if (!google) return problem("no_google", 404)
    const body = await request.json().catch(() => ({}))
    const strings = [body?.code, body?.verifier, body?.redirect]
    if (!strings.every(value => typeof value === "string" && value) || !/^http:\/\/127\.0\.0\.1:\d{1,5}\/?$/.test(body.redirect)) return problem("bad_request", 400)
    const email = await google.exchange(body.code, body.verifier, body.redirect).catch(() => null)
    if (!email || !looksLikeEmail(email)) return problem("google_failed", 400)
    const device = labelOf(body?.device, "Computer")
    return reply({ token: signInAs(emailOf(email), device), email: emailOf(email) })
  }

  const bearer = (request: Request) => request.headers.get("authorization")?.match(/^Bearer (\S+)$/)?.[1]

  function signedIn(request: Request) {
    const token = bearer(request)
    if (!token) return null
    const hash = sha256(token)
    const found = db.query("select accounts.id as id, accounts.email as email from tokens join accounts on accounts.id = tokens.account where tokens.hash = ?").get(hash) as { id: string; email: string } | null
    if (found) db.run("update tokens set used = ? where hash = ?", [now(), hash])
    return found && { ...found, hash }
  }

  function startPair(request: Request) {
    const account = signedIn(request)
    if (!account) return problem("signed_out", 401)
    const id = randomUUID()
    const code = randomBytes(16).toString("base64url")
    const device = deviceOf(account.hash)
    db.run("insert or replace into pairs (device, account, id, hash, expires) values (?, ?, ?, ?, ?)", [device, account.id, id, sha256(code), now() + pairLife])
    return reply({ id, code, device })
  }

  async function claimPair(request: Request, address: string) {
    const body = await request.json().catch(() => ({}))
    if (sentSince(`claim:${address}`) >= claimsPerAddress) return problem("too_many", 429)
    countSent(`claim:${address}`)
    if (typeof body?.code !== "string" || !isKey(body.key) || !isKey(body.proof)) return problem("bad_request", 400)
    const pair = db.query("select pairs.device as device, accounts.id as account, accounts.email as email from pairs join accounts on accounts.id = pairs.account where pairs.hash = ? and expires > ? and phone is null").get(sha256(body.code), now()) as { device: string; account: string; email: string } | null
    if (!pair) return problem("expired", 400)
    const name = labelOf(body.name, "Phone")
    const token = signedIn(request)?.id === pair.account ? bearer(request)! : signInAs(pair.email, name)
    const device = deviceOf(sha256(token))
    db.run("update pairs set phone = ?, name = ?, key = ?, proof = ? where device = ?", [device, name, body.key, body.proof, pair.device])
    return reply({ token, email: pair.email, device })
  }

  function pairState(request: Request, id: string) {
    const account = signedIn(request)
    if (!account) return problem("signed_out", 401)
    const pair = db.query("select expires, phone, name, key, proof from pairs where id = ? and device = ?").get(id, deviceOf(account.hash)) as { expires: number; phone: string | null; name: string; key: string; proof: string } | null
    if (pair?.phone) return reply({ state: "claimed", device: pair.phone, name: pair.name, key: pair.key, proof: pair.proof })
    return reply({ state: pair && pair.expires > now() ? "waiting" : "expired" })
  }

  function me(request: Request) {
    const account = signedIn(request)
    if (!account) return problem("signed_out", 401)
    const computers = db.query("select hash, device, created, used from tokens where account = ? order by created").all(account.id) as { hash: string; device: string; created: number; used: number }[]
    return reply({ email: account.email, computers: computers.map(({ hash, ...computer }) => ({ id: deviceOf(hash), ...computer, current: hash === account.hash })), profile: profileOf(account.id) })
  }

  function profileOf(account: string) {
    const found = db.query("select name, public from profiles where account = ?").get(account) as { name: string; public: number } | null
    return found && { name: found.name, public: !!found.public }
  }

  async function saveProfile(request: Request) {
    const account = signedIn(request)
    if (!account) return problem("signed_out", 401)
    const body = await request.json().catch(() => ({}))
    const name = nameOf(body?.name)
    if (!goodName(name) || typeof body?.public !== "boolean") return problem("bad_name", 400)
    const owner = db.query("select account from profiles where name = ?").get(name) as { account: string } | null
    if (owner && owner.account !== account.id) return problem("taken", 409)
    db.run("insert or replace into profiles values (?, ?, ?)", [account.id, name, body.public ? 1 : 0])
    return reply(profileOf(account.id)!)
  }

  function publicSky(name: string) {
    const found = db.query("select account from profiles where name = ? and public = 1").get(nameOf(name)) as { account: string } | null
    if (!found) return htmlPage(missingPage(), 404)
    const rows = db.query("select kind, id, data from records where account = ? and kind in ('star', 'chat', 'subject') and deleted = 0").all(found.account) as { kind: string; id: string; data: string }[]
    const of = (kind: string) => rows.filter(row => row.kind === kind).map(row => ({ ...JSON.parse(row.data), id: row.id }))
    const stars = of("star") as (Star & { at?: string })[]
    const newest = stars.reduce<(Star & { at?: string }) | null>((found, star) => (!found || (star.at ?? "") > (found.at ?? "") ? star : found), null)
    const last = newest ? newest.chat || (newest.sky ?? "").replace(/^free:/, "") : ""
    return htmlPage(skyPage(nameOf(name), stars.length, groupsOf(of("chat") as Chat[], stars, of("subject") as Subject[]), last))
  }

  function deleteAccount(request: Request) {
    const account = signedIn(request)
    if (!account) return problem("signed_out", 401)
    const shas = (db.query("select sha from blobs where account = ?").all(account.id) as { sha: string }[]).map(row => row.sha)
    db.transaction(() => {
      for (const table of ["tokens", "records", "blobs", "profiles", "pairs"]) db.run(`delete from ${table} where account = ?`, [account.id])
      db.run("delete from codes where email = ?", [account.email])
      db.run("delete from accounts where id = ?", [account.id])
    })()
    devices.signOut(account.id)
    for (const sha of shas) if (!db.query("select 1 from blobs where sha = ?").get(sha)) rmSync(blobPath(sha), { force: true })
    return reply({})
  }

  async function signOut(request: Request) {
    const account = signedIn(request)
    if (!account) return problem("signed_out", 401)
    const device = String((await request.json().catch(() => null))?.device ?? deviceOf(account.hash))
    const { changes } = db.query("delete from tokens where account = ? and substr(hash, 1, 16) = ?").run(account.id, device)
    if (!changes) return problem("not_found", 404)
    db.run("delete from pairs where device = ? or phone = ?", [device, device])
    devices.signOut(account.id, device)
    return reply({})
  }

  function changeOf(value: any): Change | null {
    if (!value || !kinds.has(value.kind) || typeof value.id !== "string" || !value.id || value.id.length > 200 || !Number.isSafeInteger(value.at)) return null
    const deleted = value.deleted === true
    if (!deleted && (value.data === undefined || JSON.stringify(value.data).length > recordSize)) return null
    return { kind: value.kind, id: value.id, at: value.at, deleted, data: deleted ? null : value.data }
  }

  const sent = (row: Row) => ({ kind: row.kind, id: row.id, at: row.at, deleted: !!row.deleted, data: row.data === null ? null : JSON.parse(row.data) })

  async function sync(request: Request) {
    const account = signedIn(request)
    if (!account) return problem("signed_out", 401)
    const body = await request.json().catch(() => null)
    const since = Number.isSafeInteger(body?.since) ? body.since : 0
    const incoming = Array.isArray(body?.changes) ? body.changes : []
    if (incoming.length > changesPerSync) return problem("too_large", 413)
    const changes = incoming.map(changeOf).filter((change: Change | null): change is Change => change !== null)
    const device = deviceOf(account.hash)
    const written = new Set<string>()
    const lost = new Set<string>()
    const current = db.query("select at, device, deleted from records where account = ? and kind = ? and id = ?")
    const lastSeq = () => (db.query("select coalesce(max(seq), 0) as seq from records where account = ?").get(account.id) as { seq: number }).seq
    db.transaction(() => {
      let seq = lastSeq()
      for (const change of changes) {
        const key = `${change.kind}/${change.id}`
        const kept = current.get(account.id, change.kind, change.id) as Kept | null
        if (kept && !replaces(change, kept, device)) {
          lost.add(key)
          continue
        }
        db.run("insert or replace into records values (?, ?, ?, ?, ?, ?, ?, ?)", [account.id, change.kind, change.id, ++seq, change.at, device, change.deleted ? 1 : 0, change.deleted ? null : JSON.stringify(change.data)])
        written.add(key)
        lost.delete(key)
      }
    })()
    const rows = db.query("select kind, id, seq, at, deleted, data from records where account = ? and seq > ? order by seq limit ?").all(account.id, since, page + 1) as Row[]
    const more = rows.length > page
    const shown = rows.slice(0, page)
    const back = shown.filter(row => !written.has(`${row.kind}/${row.id}`))
    for (const key of lost) {
      if (shown.some(row => `${row.kind}/${row.id}` === key)) continue
      const [kind, ...id] = key.split("/")
      back.push(db.query("select kind, id, seq, at, deleted, data from records where account = ? and kind = ? and id = ?").get(account.id, kind, id.join("/")) as Row)
    }
    return reply({ changes: back.map(sent), cursor: more ? shown[shown.length - 1].seq : lastSeq(), more })
  }

  const blobPath = (sha: string) => join(blobs, sha.slice(0, 2), sha)
  const holds = (account: string, sha: string) => !!db.query("select 1 from blobs where account = ? and sha = ?").get(account, sha)
  const used = (account: string) => (db.query("select coalesce(sum(size), 0) as n from blobs where account = ?").get(account) as { n: number }).n

  async function putBlob(request: Request, sha: string) {
    const account = signedIn(request)
    if (!account) return problem("signed_out", 401)
    const size = Number(request.headers.get("content-length"))
    if (!Number.isSafeInteger(size) || size > blobSize) return problem("too_large", 413)
    if (holds(account.id, sha)) return reply({})
    if (used(account.id) + size > quota) return problem("full", 413)
    const temp = join(blobs, "incoming", randomUUID())
    mkdirSync(dirname(temp), { recursive: true })
    const hash = createHash("sha256")
    const writer = Bun.file(temp).writer()
    let got = 0
    for await (const chunk of request.body ?? []) {
      got += chunk.length
      if (got > size) break
      hash.update(chunk)
      writer.write(chunk)
    }
    await writer.end()
    if (got !== size || hash.digest("hex") !== sha) {
      rmSync(temp, { force: true })
      return problem("bad_blob", 400)
    }
    mkdirSync(dirname(blobPath(sha)), { recursive: true })
    if (existsSync(blobPath(sha))) rmSync(temp)
    else renameSync(temp, blobPath(sha))
    db.run("insert or ignore into blobs values (?, ?, ?)", [account.id, sha, size])
    return reply({})
  }

  function getBlob(request: Request, sha: string, head: boolean) {
    const account = signedIn(request)
    if (!account) return problem("signed_out", 401)
    if (!holds(account.id, sha)) return problem("not_found", 404)
    return head ? new Response(null) : new Response(Bun.file(blobPath(sha)))
  }

  async function getApp(request: Request, wantsFile: boolean) {
    if (!signedIn(request)) return problem("signed_out", 401)
    const found = app && (await Bun.file(join(app, "android.json")).json().catch(() => null))
    if (!found) return problem("not_found", 404)
    const { version, build, sha256, size } = found
    if (!wantsFile) return reply({ version, build, sha256, size })
    const file = Bun.file(join(app, `${sha256}.apk`))
    return (await file.exists()) ? new Response(file, { headers: { etag: `"${sha256}"` } }) : problem("not_found", 404)
  }

  function link(request: Request, server: Server<Seat>) {
    const account = signedIn(request)
    if (!account) return problem("signed_out", 401)
    const seat = { account: account.id, device: deviceOf(account.hash) }
    if (!devices.admits(seat)) return problem("too_many", 429)
    return server.upgrade(request, { data: seat }) ? undefined : problem("bad_request", 400)
  }

  const server = Bun.serve<Seat>({
    port,
    websocket: devices.websocket,
    maxRequestBodySize: blobSize + 1024,
    async fetch(request, server) {
      const direct = server.requestIP(request)?.address ?? ""
      const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
      const address = (direct === "127.0.0.1" || direct === "::1" || direct === "::ffff:127.0.0.1") && forwarded ? forwarded : direct
      const { pathname } = new URL(request.url)
      const route = `${request.method} ${pathname}`
      const blob = /^\/v1\/blobs\/([0-9a-f]{64})$/.exec(pathname)?.[1]
      const limit = blob ? blobSize : pathname === "/v1/sync" ? syncSize : smallSize
      if (Number(request.headers.get("content-length") ?? 0) > limit) return problem("too_large", 413)
      if (blob && request.method === "PUT") return putBlob(request, blob)
      if (blob && (request.method === "GET" || request.method === "HEAD")) return getBlob(request, blob, request.method === "HEAD")
      if (route === "POST /v1/code") return sendCode(request, address)
      if (route === "POST /v1/verify") return verify(request)
      if (route === "POST /v1/pair") return startPair(request)
      if (route === "POST /v1/pair/claim") return claimPair(request, address)
      const pair = /^\/v1\/pair\/([0-9a-f-]{36})$/.exec(pathname)?.[1]
      if (pair && request.method === "GET") return pairState(request, pair)
      if (route === "GET /v1/app/android") return getApp(request, false)
      if (route === "GET /v1/app/android/apk") return getApp(request, true)
      if (route === "GET /v1/link") return link(request, server)
      if (route === "GET /v1/me") return me(request)
      if (route === "DELETE /v1/me") return deleteAccount(request)
      if (route === "POST /v1/profile") return saveProfile(request)
      if (route === "POST /v1/signout") return signOut(request)
      if (route === "POST /v1/sync") return sync(request)
      if (route === "GET /v1/google") return google ? reply({ client: google.client, auth: google.auth }) : problem("no_google", 404)
      if (route === "POST /v1/google") return withGoogle(request)
      const sky = /^\/@([^/]+)$/.exec(pathname)?.[1]
      if (sky && request.method === "GET") return publicSky(decodeURIComponent(sky))
      return problem("not_found", 404)
    },
  })
  return { server, db }
}

export const realGoogle = (client: string, secret: string): Google => ({
  client,
  auth: "https://accounts.google.com/o/oauth2/v2/auth",
  async exchange(code, verifier, redirect) {
    const response = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ code, code_verifier: verifier, redirect_uri: redirect, client_id: client, client_secret: secret, grant_type: "authorization_code" }),
    })
    if (!response.ok) return null
    const { id_token } = await response.json()
    const claims = JSON.parse(Buffer.from(String(id_token).split(".")[1] ?? "", "base64url").toString())
    const issued = ["accounts.google.com", "https://accounts.google.com"].includes(claims.iss)
    return issued && claims.aud === client && claims.email_verified === true && claims.exp * 1000 > Date.now() ? claims.email : null
  },
})

function devGoogle(email: string): Google {
  const page = Bun.serve({
    port: 0,
    fetch(request) {
      const asked = new URL(request.url).searchParams
      const back = new URL(asked.get("redirect_uri") ?? "")
      back.searchParams.set("code", "dev")
      back.searchParams.set("state", asked.get("state") ?? "")
      return Response.redirect(back.toString(), 302)
    },
  })
  return { client: "dev", auth: `http://localhost:${page.port}/`, exchange: async code => (code === "dev" ? email : null) }
}

export const mailtrap = (token: string, from: string): Mailer => async (to, code) => {
  const response = await fetch("https://send.api.mailtrap.io/api/send", {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify({
      from: { email: from, name: "Skyra" },
      to: [{ email: to }],
      subject: `${code} is your Skyra code`,
      text: `Your Skyra code is ${code}. It works for 10 minutes.\n\nIf you did not ask to sign in to Skyra, you can ignore this email.`,
      category: "sign-in",
    }),
  })
  if (!response.ok) throw new Error(`mailtrap answered ${response.status}`)
}

if (import.meta.main) {
  const { SKYRA_DB, SKYRA_SECRET, MAILTRAP_API_TOKEN, SKYRA_MAIL_FROM, SKYRA_DEV, SKYRA_DEV_CODE, SKYRA_DEV_GOOGLE, SKYRA_BLOBS, SKYRA_QUOTA_MB, SKYRA_APP_DIR, PORT } = process.env
  const { SKYRA_GOOGLE_CLIENT, SKYRA_GOOGLE_SECRET } = process.env
  if (!SKYRA_SECRET) throw new Error("SKYRA_SECRET is not set")
  if (!MAILTRAP_API_TOKEN && SKYRA_DEV !== "1") throw new Error("MAILTRAP_API_TOKEN is not set")
  const mail: Mailer = MAILTRAP_API_TOKEN ? mailtrap(MAILTRAP_API_TOKEN, SKYRA_MAIL_FROM ?? "sign-in@obayy.dev") : async (to, code) => console.log(`code for ${to}: ${code}`)
  const fixed = SKYRA_DEV === "1" && SKYRA_DEV_CODE ? () => SKYRA_DEV_CODE : undefined
  const quota = SKYRA_QUOTA_MB ? Number(SKYRA_QUOTA_MB) * 1024 * 1024 : undefined
  const google = SKYRA_GOOGLE_CLIENT && SKYRA_GOOGLE_SECRET ? realGoogle(SKYRA_GOOGLE_CLIENT, SKYRA_GOOGLE_SECRET) : SKYRA_DEV === "1" && SKYRA_DEV_GOOGLE ? devGoogle(SKYRA_DEV_GOOGLE) : undefined
  const { server } = serve({ db: SKYRA_DB ?? "skyra.db", secret: SKYRA_SECRET, mail, port: Number(PORT ?? 8787), newCode: fixed, blobs: SKYRA_BLOBS ?? "blobs", quota, google, app: SKYRA_APP_DIR })
  console.log(`skyra server on ${server.port}`)
}
