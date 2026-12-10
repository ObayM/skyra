import { randomBytes, timingSafeEqual } from "node:crypto"
import { createSdkMcpServer } from "../../vendor/agent.js"

type Tool = { name: string; description: string; inputSchema: unknown; handler: (args: any, extra: unknown) => Promise<unknown> }
type Route = { token: Buffer; tools: Tool[] }
type Message = { jsonrpc?: string; id?: string | number | null; method?: string; params?: unknown }

export type McpHttp = ReturnType<typeof startMcpServer>

const endpoint = "/mcp"

const empty = (status: number, headers?: Record<string, string>) => new Response(null, { status, headers })

const mediaTypes = (header: string | null) =>
  (header ?? "")
    .split(",")
    .map(part => part.split(";")[0].trim().toLowerCase())
    .filter(Boolean)

const isObject = (value: unknown): value is Message => !!value && typeof value === "object" && !Array.isArray(value)

const isRequest = (m: Message) => typeof m.method === "string" && (typeof m.id === "string" || typeof m.id === "number")

const isNotificationOrReply = (m: Message) => typeof m.method === "string" || "result" in m || "error" in m

function rpcError(id: unknown, code: number, message: string) {
  return Response.json({ jsonrpc: "2.0", id: id ?? null, error: { code, message } }, { status: 400 })
}

async function answer(tools: Tool[], message: Message) {
  const { instance } = createSdkMcpServer({ name: "skyra", version: "1.0.0", tools: tools.map(t => ({ ...t, _meta: { "antigravity/alwaysLoad": true } })) })
  const reply = Promise.withResolvers<object>()
  const transport = {
    onmessage: undefined as ((m: Message) => void) | undefined,
    onclose: undefined as (() => void) | undefined,
    onerror: undefined as ((e: Error) => void) | undefined,
    async start() {},
    async send(m: Message) {
      if (m.id === message.id && !("method" in m)) reply.resolve(m)
    },
    async close() {
      transport.onclose?.()
    },
  }
  await instance.connect(transport)
  transport.onmessage!(message)
  try {
    return await reply.promise
  } finally {
    await instance.close().catch(() => {})
  }
}

export function startMcpServer(log: (...parts: unknown[]) => void = () => {}) {
  const routes = new Set<Route>()

  function routeFor(header: string | null) {
    const match = /^Bearer ([0-9a-f]{64})$/.exec(header ?? "")
    if (!match) return null
    const token = Buffer.from(match[1], "hex")
    for (const route of routes) if (timingSafeEqual(route.token, token)) return route
    return null
  }

  async function handle(request: Request, port: number) {
    const host = request.headers.get("host")
    if ((host !== `127.0.0.1:${port}` && host !== `localhost:${port}`) || request.headers.has("origin")) {
      log("mcp refused host or origin", host, request.headers.get("origin"))
      return empty(403)
    }
    if (new URL(request.url).pathname !== endpoint) return empty(404)
    const route = routeFor(request.headers.get("authorization"))
    if (!route) {
      log("mcp refused token")
      return empty(401)
    }
    if (request.method !== "POST") return empty(405, { allow: "POST" })
    if (mediaTypes(request.headers.get("content-type"))[0] !== "application/json") return empty(415)
    const accepted = mediaTypes(request.headers.get("accept"))
    if (!accepted.includes("application/json") || !accepted.includes("text/event-stream")) return empty(406)
    let message: unknown
    try {
      message = await request.json()
    } catch {
      return rpcError(null, -32700, "Parse error")
    }
    if (!isObject(message)) return rpcError(null, -32600, "Send one JSON-RPC message per request")
    if (!isRequest(message)) return isNotificationOrReply(message) ? empty(202) : rpcError(message.id, -32600, "Invalid request")
    return Response.json(await answer(route.tools, message))
  }

  const server = Bun.serve({ hostname: "127.0.0.1", port: 0, idleTimeout: 240, fetch: request => handle(request, server.port!) })
  const url = `http://127.0.0.1:${server.port}${endpoint}`

  return {
    url,
    port: server.port!,
    open(tools: Tool[]) {
      const route = { token: randomBytes(32), tools }
      routes.add(route)
      return { url, token: route.token.toString("hex"), close: () => void routes.delete(route) }
    },
    stop: () => server.stop(true),
  }
}
