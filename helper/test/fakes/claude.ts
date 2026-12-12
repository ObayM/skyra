const send = (message: object) => process.stdout.write(JSON.stringify(message) + "\n")
const session = process.argv.find(arg => arg.startsWith("--session-id="))?.slice(13) ?? process.argv[process.argv.indexOf("--session-id") + 1] ?? "fake-session"
const words = (text: string) => send({ type: "stream_event", parent_tool_use_id: null, session_id: session, event: { type: "content_block_delta", index: 0, delta: { type: "text_delta", text } } })
const failed = (error: string, text: string) => {
  send({ type: "assistant", error, parent_tool_use_id: null, session_id: session, message: { role: "assistant", content: [{ type: "text", text }] } })
  send({ type: "result", subtype: "success", is_error: true, result: text, session_id: session, total_cost_usd: 0, duration_ms: 1, usage: {} })
}

function play(text: string) {
  words("Part of a reply")
  if (text === "limit") {
    send({ type: "rate_limit_event", session_id: session, rate_limit_info: { status: "rejected", resetsAt: 1797096000, rateLimitType: "five_hour", overageStatus: "rejected" } })
    return failed("rate_limit", "You've hit your limit · resets 5pm")
  }
  if (text === "signed out") return failed("authentication_failed", "OAuth token has expired. Please run /login")
  send({ type: "result", subtype: "success", is_error: false, result: "", session_id: session, total_cost_usd: 0, duration_ms: 1, usage: {} })
}

let buffer = ""
for await (const chunk of process.stdin) {
  buffer += new TextDecoder().decode(chunk)
  let newline
  while ((newline = buffer.indexOf("\n")) >= 0) {
    const message = JSON.parse(buffer.slice(0, newline))
    buffer = buffer.slice(newline + 1)
    if (message.type === "control_request") send({ type: "control_response", response: { subtype: "success", request_id: message.request_id, response: {} } })
    else if (message.type === "user") {
      const content = message.message.content
      play(typeof content === "string" ? content : content.find((b: any) => b.type === "text")?.text ?? "")
    }
  }
}
