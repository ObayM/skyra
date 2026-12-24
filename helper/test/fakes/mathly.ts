import { createHash } from "node:crypto"

export const slopeSource = `lesson "Slope" {
  summary: "How steep a line is."
  unit: "Graphs"

  slide "Rise over run" {
    id: "rise"
    > The slope of a line is how much it rises for each step to the right.
    scene plane {
      x: [-1, 5]
      y: [-1, 5]
      param m = 1 { range: [-2, 2], step: 0.5 }
      slider m
      curve line = m * x
    }
  }

  slide "Try it" {
    id: "try"
    quiz {
      ask "A line rises 6 for every 2 to the right. What is its slope?"
      * "3"
      - "12" { why: "Rise times run. Which one do you divide by?" }
      - "1/3"
    }
  }
}`

const lesson = (key: string, title: string, summary: string | null = null) => ({ lessonKey: key, title, description: summary })

export const fakeCatalog = [
  {
    id: "c-alg",
    name: "Algebra basics",
    description: "Equations and graphs.",
    lang: "en",
    subject: "math",
    part: null,
    units: [
      { name: "Linear equations", lessons: [lesson("lin-1", "Balancing an equation", "Do the same to both sides."), lesson("lin-2", "Two-step equations")] },
      { name: "Graphs", lessons: [lesson("slope-1", "Slope", "How steep a line is.")] },
    ],
  },
  {
    id: "c-jabr",
    name: "أساسيات الجبر",
    description: null,
    lang: "ar",
    subject: "math",
    part: "1",
    units: [{ name: "المعادلات", lessons: [lesson("ar-lin-1", "موازنة المعادلة")] }],
  },
]

const flat = fakeCatalog.flatMap(course => course.units.flatMap(unit => unit.lessons.map(l => ({ ...l, unit: unit.name, course }))))

function browse(args: any) {
  if (!args.course) {
    const courses = fakeCatalog.map(({ units, description, ...course }) => ({ ...course, summary: description, units: units.length, lessons: units.flatMap(u => u.lessons).length }))
    return { text: JSON.stringify({ count: courses.length, courses }) }
  }
  const course = fakeCatalog.find(c => c.id === args.course || c.name.toLowerCase() === String(args.course).toLowerCase())
  if (!course) return { text: `No published course "${args.course}". Call browse_catalog with no course to list them.`, isError: true }
  const { units, description, ...about } = course
  return { text: JSON.stringify({ course: { ...about, summary: description }, units: units.map(u => ({ name: u.name, lessons: u.lessons.map(l => ({ key: l.lessonKey, title: l.title, summary: l.description })) })) }) }
}

function find(args: any) {
  const wanted = String(args.query ?? "").toLowerCase()
  const lessons = flat.filter(l => l.title.toLowerCase().includes(wanted)).map(l => ({ key: l.lessonKey, title: l.title, course: l.course.name, unit: l.unit }))
  return { text: JSON.stringify({ count: lessons.length, lessons }) }
}

function get(args: any) {
  const found = flat.find(l => l.lessonKey === args.key)
  if (!found) return { text: `No published lesson with key "${args.key}"`, isError: true }
  const header = [`# ${found.title}`, `key: ${found.lessonKey}`, `course: ${found.course.name}`, "", "## Outline (2 slides)", "1. rise | Rise over run", "2. try | Try it | exercise: quiz", ""]
  if (args.slides) return { text: [...header, `## Slides ${JSON.stringify(args.slides)}`].join("\n") }
  return { text: [...header, "## Source", "```limn", slopeSource, "```"].join("\n") }
}

const tools: Record<string, (args: any) => { text: string; isError?: boolean }> = { browse_catalog: browse, find_lessons: find, get_lesson: get }

const base64url = (data: string) => createHash("sha256").update(data).digest("base64url")
const isLoopback = (url: URL) => url.hostname === "127.0.0.1"

export function startFakeMathly({ deny = false, forbidden = false, expiresIn = 3600, port = 0, asks = false } = {}) {
  const clients = new Map<string, string[]>()
  const codes = new Map<string, { client: string; challenge: string; redirect: string }>()
  const access = new Map<string, number>()
  const refresh = new Set<string>()
  const calls: { name: string; args: any }[] = []
  const tokenRequests: Record<string, string>[] = []
  let made = 0
  const next = (prefix: string) => `${prefix}-${++made}`

  function issue(resource: string | undefined) {
    const token = (resource === `${origin}/api/mcp` ? "at" : "opaque") + `-${++made}`
    access.set(token, Date.now() + expiresIn * 1000)
    const renewal = next("rt")
    refresh.add(renewal)
    return { access_token: token, refresh_token: renewal, expires_in: expiresIn, token_type: "Bearer" }
  }

  const redirectAllowed = (client: string, redirect: string) => {
    const asked = new URL(redirect)
    return (clients.get(client) ?? []).some(uri => {
      const known = new URL(uri)
      return isLoopback(known) ? known.hostname === asked.hostname && known.pathname === asked.pathname : uri === redirect
    })
  }

  const server = Bun.serve({
    hostname: "127.0.0.1",
    port,
    async fetch(request) {
      const url = new URL(request.url)
      const path = url.pathname
      if (path === "/.well-known/oauth-protected-resource/api/mcp") return Response.json({ resource: `${origin}/api/mcp`, authorization_servers: [`${origin}/api/auth`] })
      if (path === "/.well-known/oauth-authorization-server/api/auth")
        return Response.json({ issuer: `${origin}/api/auth`, authorization_endpoint: `${origin}/api/auth/oauth2/authorize`, token_endpoint: `${origin}/api/auth/oauth2/token`, registration_endpoint: `${origin}/api/auth/oauth2/register`, code_challenge_methods_supported: ["S256"] })
      if (path === "/api/auth/oauth2/register") {
        const body: any = await request.json()
        if (body.token_endpoint_auth_method !== "none" || !body.redirect_uris?.length) return Response.json({ error: "invalid_client_metadata" }, { status: 400 })
        const id = next("client")
        clients.set(id, body.redirect_uris)
        return Response.json({ client_id: id, redirect_uris: body.redirect_uris }, { status: 201 })
      }
      if (path === "/api/auth/oauth2/authorize") {
        const q = url.searchParams
        const redirect = q.get("redirect_uri") ?? ""
        if (!redirectAllowed(q.get("client_id") ?? "", redirect) || q.get("code_challenge_method") !== "S256") return new Response("bad request", { status: 400 })
        const back = new URL(redirect)
        back.searchParams.set("state", q.get("state") ?? "")
        if (deny) back.searchParams.set("error", "access_denied")
        else {
          const code = next("code")
          codes.set(code, { client: q.get("client_id")!, challenge: q.get("code_challenge")!, redirect })
          back.searchParams.set("code", code)
        }
        if (asks) return new Response(`<meta name="viewport" content="width=device-width"><button style="font-size:24px;padding:20px" onclick="fetch('/').then(() => location.assign('${back}'))">Allow</button>`, { headers: { "content-type": "text/html" } })
        return Response.redirect(back.toString(), 302)
      }
      if (path === "/api/auth/oauth2/token") {
        const form = Object.fromEntries(new URLSearchParams(await request.text()))
        tokenRequests.push(form)
        if (form.grant_type === "authorization_code") {
          const code = codes.get(form.code ?? "")
          codes.delete(form.code ?? "")
          if (!code || code.client !== form.client_id || code.redirect !== form.redirect_uri || base64url(form.code_verifier ?? "") !== code.challenge) return Response.json({ error: "invalid_grant" }, { status: 400 })
          return Response.json(issue(form.resource))
        }
        if (form.grant_type === "refresh_token" && refresh.delete(form.refresh_token ?? "")) return Response.json(issue(form.resource))
        return Response.json({ error: "invalid_grant" }, { status: 400 })
      }
      if (path === "/api/mcp" && request.method === "POST") {
        const token = /^Bearer (\S+)$/.exec(request.headers.get("authorization") ?? "")?.[1] ?? ""
        if (!token.startsWith("at-") || (access.get(token) ?? 0) < Date.now()) return Response.json({ error: "Unauthorized" }, { status: 401 })
        if (forbidden) return Response.json({ error: "Forbidden" }, { status: 403 })
        const body: any = await request.json()
        const run = tools[body.params?.name]
        if (body.method !== "tools/call" || !run) return Response.json({ jsonrpc: "2.0", id: body.id, error: { code: -32601, message: "unknown" } })
        calls.push({ name: body.params.name, args: body.params.arguments })
        const { text, isError } = run(body.params.arguments ?? {})
        return Response.json({ jsonrpc: "2.0", id: body.id, result: { content: [{ type: "text", text }], ...(isError ? { isError } : {}) } })
      }
      return new Response("not found", { status: 404 })
    },
  })
  const origin = `http://127.0.0.1:${server.port}`

  return {
    origin,
    clients,
    calls,
    tokenRequests,
    grant() {
      const tokens = issue(`${origin}/api/mcp`)
      return { origin, clientId: next("client"), tokenUrl: `${origin}/api/auth/oauth2/token`, access: tokens.access_token, refresh: tokens.refresh_token, expires: Date.now() + expiresIn * 1000 }
    },
    expire: () => access.forEach((_, token) => access.set(token, 0)),
    forgetRefresh: () => refresh.clear(),
    stop: () => server.stop(true),
  }
}
