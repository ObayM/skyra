const out = (msg: object) => process.stdout.write(JSON.stringify(msg) + "\n")
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))
const running = new Map<string, { stopped: boolean }>()

const english = `Before I show you, make a guess. If a planet sits **twice as far** from the sun as Earth, is its year twice as long, more, or less?

Think about it for a second, then tell me which one you picked and why. The rule behind it is $T² = r³$, but don't use it yet.`

const arabic = `قبل أن أشرح، خمّن أولاً. إذا كان كوكب أبعد عن الشمس بمرتين من الأرض، فهل تكون سنته أطول بمرتين، أم أكثر، أم أقل؟

القانون الذي سنصل إليه هو $T² = r³$، ومنه نجد أن $T = 2^{1.5} ≈ 2.83$ سنة.`

async function reply(chat: string, text: string) {
  const turn = { stopped: false }
  running.set(chat, turn)
  await sleep(900)
  const body = /[؀-ۿ]/.test(text) ? arabic : english
  for (const word of body.split(/(?<=\s)/)) {
    if (turn.stopped) break
    out({ type: "text", chat, delta: word })
    await sleep(25 + Math.random() * 35)
  }
  running.delete(chat)
  out({ type: "done", chat, session: `fake-${chat}` })
}

out({ type: "hello", claude: "fake", version: "fake", signedIn: true })

for await (const line of console) {
  if (!line.trim()) continue
  const msg = JSON.parse(line)
  if (msg.type === "open") out({ type: "ready", chat: msg.chat, session: msg.resume ?? `fake-${msg.chat}`, model: "fake" })
  if (msg.type === "send") reply(msg.chat, msg.text)
  if (msg.type === "stop") { const t = running.get(msg.chat); if (t) t.stopped = true }
}
