import { imagesNote } from "../../src/providers/api.ts"

export type Reply = { say?: (string | number)[]; calls?: { name: string; args?: object }[]; status?: number; error?: string; headers?: Record<string, string> }

type Options = { key?: string; models?: object[]; noImages?: boolean; noReasoning?: boolean }

const defaultModels = [{ id: "fake-1", name: "Fake One" }, { id: "fake-2" }, { id: "text-embedding-3-small" }]

const textOf = (content: any) => (typeof content === "string" ? content : (content ?? []).find((p: any) => p.type === "text")?.text ?? "")

const hasImages = (body: any) => body.messages.some((m: any) => Array.isArray(m.content) && m.content.some((p: any) => p.type === "image_url"))

export function repliesFor(text: string): Reply[] {
  const scripted = /^replies (.+)$/m.exec(text)
  if (scripted) return JSON.parse(scripted[1])
  if (text === "stream") return [{ say: ["Hel", "lo"] }]
  if (text === "slow") return [{ say: ["Hel", 1500, "lo"] }]
  return [{ say: [`You said: ${text}`] }]
}

function pick(messages: any[]) {
  let anchor = messages.length - 1
  while (anchor > 0 && !(messages[anchor].role === "user" && textOf(messages[anchor].content) !== imagesNote)) anchor--
  const step = messages.slice(anchor).filter(m => m.role === "assistant").length
  return repliesFor(textOf(messages[anchor].content))[step] ?? { say: [] }
}

const line = (value: object) => `data: ${JSON.stringify(value)}\n\n`
const delta = (value: object) => line({ choices: [{ index: 0, delta: value }] })

function stream(reply: Reply, signal: AbortSignal) {
  const encoder = new TextEncoder()
  return new ReadableStream({
    async start(controller) {
      const send = (text: string) => !signal.aborted && controller.enqueue(encoder.encode(text))
      try {
        for (const part of reply.say ?? []) {
          if (typeof part === "number") await Bun.sleep(part)
          else send(delta({ content: part }))
        }
        for (const [index, call] of (reply.calls ?? []).entries()) {
          const args = JSON.stringify(call.args ?? {})
          send(delta({ tool_calls: [{ index, id: `call-${index}`, type: "function", function: { name: call.name, arguments: "" } }] }))
          send(delta({ tool_calls: [{ index, function: { arguments: args.slice(0, 5) } }] }))
          send(delta({ tool_calls: [{ index, function: { arguments: args.slice(5) } }] }))
        }
        send(line({ choices: [{ index: 0, delta: {}, finish_reason: reply.calls?.length ? "tool_calls" : "stop" }] }))
        send(line({ choices: [], usage: { prompt_tokens: 10, completion_tokens: 5, prompt_tokens_details: { cached_tokens: 3 }, cost: 0.0001 } }))
        send("data: [DONE]\n\n")
        controller.close()
      } catch {}
    },
  })
}

const refuse = (status: number, message: string, headers?: Record<string, string>) => Response.json({ error: { message } }, { status, headers })

export function startFakeApi({ key = "sk-good", models = defaultModels, noImages, noReasoning }: Options = {}) {
  const requests: any[] = []
  const auths: (string | null)[] = []
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    async fetch(request) {
      const path = new URL(request.url).pathname
      auths.push(request.headers.get("authorization"))
      if (key && request.headers.get("authorization") !== `Bearer ${key}`) return refuse(401, "Invalid API key")
      if (path === "/v1/models") return Response.json({ object: "list", data: models })
      if (path !== "/v1/chat/completions") return refuse(404, "not found")
      const body = await request.json()
      requests.push(body)
      if (noReasoning && body.reasoning_effort) return refuse(400, "Unrecognized request argument supplied: reasoning_effort")
      if (noImages && hasImages(body)) return refuse(404, "No endpoints found that support image input")
      const reply = pick(body.messages)
      if (reply.status) return refuse(reply.status, reply.error ?? "refused", reply.headers)
      return new Response(stream(reply, request.signal), { headers: { "content-type": "text/event-stream" } })
    },
  })
  return { url: `http://127.0.0.1:${server.port}/v1`, requests, auths, stop: () => server.stop(true) }
}
