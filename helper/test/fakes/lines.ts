import { appendFileSync } from "node:fs"
import { join } from "node:path"

const out = (message: object) => process.stdout.write(JSON.stringify(message) + "\n")
const file = join(process.env.SKYRA_DATA!, "lines.jsonl")

appendFileSync(file, JSON.stringify({ type: "started" }) + "\n")
out({ type: "hello", providers: [{ id: "claude", path: "/secret/claude", version: "1", signedIn: true }] })

for await (const line of console) {
  if (!line) continue
  appendFileSync(file, line + "\n")
  const { type, chat, text } = JSON.parse(line)
  if (type === "open") out({ type: "ready", chat, session: "s-1", model: "fake" })
  if (type === "stop") out({ type: "done", chat, session: "s-1" })
  if (type !== "send" || text === "hang") continue
  if (text === "crash") process.exit(3)
  if (text === "gone") out({ type: "error", chat, kind: "no_claude", message: "/secret/path" })
  if (text === "exam") out({ type: "exam_mark", chat, number: 1, total: 2, result: "right", concept: "Limits" })
  if (text === "junk") process.stdout.write("not json\n")
  out({ type: "field", chat, field: "maths" })
  out({ type: "text", chat, delta: `You said ${text}` })
  out({ type: "done", chat, session: "s-2" })
}
