export type Server = { url: string; auth: string }
export type Step = { say?: string; call?: string; args?: object; wait?: number }

export function toolSteps(text: string): Step[] | null {
  const match = /^tools (.+)$/m.exec(text)
  return match ? JSON.parse(match[1]) : null
}

export async function callTool(server: Server, name: string, args: object = {}) {
  const response = await fetch(server.url, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream", authorization: server.auth },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }),
  })
  return response.status === 200 ? (await response.json()).result : { status: response.status }
}
