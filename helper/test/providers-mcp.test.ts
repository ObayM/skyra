import { afterAll, expect, test } from "bun:test"
import { tool, z } from "../vendor/agent.js"
import { startMcpServer } from "../src/providers/mcp-http.ts"

const echo = tool("echo", "Echo text back.", { text: z.string() }, async ({ text }) => ({ content: [{ type: "text", text: `echo ${text}` }] }))
const other = tool("other", "Another chat's tool.", {}, async () => ({ content: [{ type: "text", text: "other" }] }))

const server = startMcpServer()
const a = server.open([echo])
const b = server.open([other])
afterAll(() => server.stop())

const json = { "content-type": "application/json", accept: "application/json, text/event-stream" }
const auth = (token: string) => ({ ...json, authorization: `Bearer ${token}` })
let nextId = 0

async function post(headers: Record<string, string>, body: unknown) {
  const response = await fetch(server.url, { method: "POST", headers, body: typeof body === "string" ? body : JSON.stringify(body) })
  const text = await response.text()
  return { status: response.status, body: text ? JSON.parse(text) : null, headers: response.headers }
}

const rpc = (token: string, method: string, params: object = {}) => post(auth(token), { jsonrpc: "2.0", id: ++nextId, method, params })

async function raw(host: string) {
  const { promise, resolve } = Promise.withResolvers<string>()
  let reply = ""
  const body = JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" })
  const socket = await Bun.connect({
    hostname: "127.0.0.1",
    port: server.port,
    socket: {
      data: (_, chunk) => {
        reply += new TextDecoder().decode(chunk)
        resolve(reply)
      },
      close: () => resolve(reply),
    },
  })
  socket.write(`POST /mcp HTTP/1.1\r\nHost: ${host}\r\nAuthorization: Bearer ${a.token}\r\nContent-Type: application/json\r\nAccept: application/json, text/event-stream\r\nContent-Length: ${body.length}\r\nConnection: close\r\n\r\n${body}`)
  const text = await promise
  socket.end()
  return Number(text.split(" ")[1])
}

test("listens on 127.0.0.1 only", () => {
  expect(server.url).toBe(`http://127.0.0.1:${server.port}/mcp`)
  expect(a.token).toMatch(/^[0-9a-f]{64}$/)
  expect(a.token).not.toBe(b.token)
})

test("initialize, list and call a tool", async () => {
  const init = await rpc(a.token, "initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "1" } })
  expect(init.status).toBe(200)
  expect(init.headers.get("content-type")).toStartWith("application/json")
  expect(init.body.result.serverInfo.name).toBe("skyra")
  expect((await post(auth(a.token), { jsonrpc: "2.0", method: "notifications/initialized" })).status).toBe(202)
  const list = await rpc(a.token, "tools/list")
  expect(list.body.result.tools.map((t: any) => t.name)).toEqual(["echo"])
  expect(list.body.result.tools[0]._meta).toEqual({ "antigravity/alwaysLoad": true })
  const call = await rpc(a.token, "tools/call", { name: "echo", arguments: { text: "hi" } })
  expect(call.body.result.content).toEqual([{ type: "text", text: "echo hi" }])
})

test("each token sees only its own chat's tools", async () => {
  expect((await rpc(b.token, "tools/list")).body.result.tools.map((t: any) => t.name)).toEqual(["other"])
  const call = await rpc(b.token, "tools/call", { name: "echo", arguments: { text: "hi" } })
  expect(call.body.error ?? call.body.result.isError).toBeTruthy()
})

test("a missing, malformed, wrong or closed token is refused", async () => {
  const body = { jsonrpc: "2.0", id: 1, method: "tools/list" }
  expect((await post(json, body)).status).toBe(401)
  expect((await post({ ...json, authorization: "Bearer nope" }, body)).status).toBe(401)
  expect((await post({ ...json, authorization: a.token }, body)).status).toBe(401)
  expect((await post(auth("0".repeat(64)), body)).status).toBe(401)
  const closed = server.open([echo])
  expect((await post(auth(closed.token), body)).status).toBe(200)
  closed.close()
  expect((await post(auth(closed.token), body)).status).toBe(401)
})

test("any Origin header is refused, even with the right token", async () => {
  const body = { jsonrpc: "2.0", id: 1, method: "tools/list" }
  expect((await post({ ...auth(a.token), origin: "http://evil.example" }, body)).status).toBe(403)
  expect((await post({ ...auth(a.token), origin: "null" }, body)).status).toBe(403)
})

test("a Host other than 127.0.0.1 or localhost on this port is refused", async () => {
  expect(await raw(`127.0.0.1:${server.port}`)).toBe(200)
  expect(await raw(`localhost:${server.port}`)).toBe(200)
  expect(await raw(`evil.example:${server.port}`)).toBe(403)
  expect(await raw("127.0.0.1")).toBe(403)
  expect(await raw(`127.0.0.1:${server.port + 1}`)).toBe(403)
})

test("only POST with JSON on /mcp", async () => {
  const get = await fetch(server.url, { headers: auth(a.token) })
  expect(get.status).toBe(405)
  expect(get.headers.get("allow")).toBe("POST")
  expect((await fetch(server.url.replace("/mcp", "/other"), { method: "POST", headers: auth(a.token), body: "{}" })).status).toBe(404)
  const body = { jsonrpc: "2.0", id: 1, method: "tools/list" }
  expect((await post({ ...auth(a.token), "content-type": "text/plain" }, body)).status).toBe(415)
  expect((await post({ ...auth(a.token), accept: "application/json" }, body)).status).toBe(406)
  expect((await post(auth(a.token), "{not json")).status).toBe(400)
  expect((await post(auth(a.token), [body])).status).toBe(400)
})
