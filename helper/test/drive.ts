import { tmpdir } from "node:os"
import { join } from "node:path"

const main = join(import.meta.dir, "../src/main.ts")
const cwd = process.env.SKYRA_TEST_CWD ?? tmpdir()
const t0 = performance.now()
const now = () => Math.round(performance.now() - t0)

function startHelper(env: Record<string, string | undefined> = process.env) {
  const proc = Bun.spawn([process.execPath, main], { stdin: "pipe", stdout: "pipe", stderr: "pipe", env })
  const seen: any[] = []
  const logs: string[] = []
  ;(async () => {
    for await (const chunk of proc.stderr) {
      const text = new TextDecoder().decode(chunk)
      logs.push(text)
      process.stderr.write(text)
    }
  })()
  const waiters: { test: (m: any) => boolean; resolve: (m: any) => void }[] = []
  const reply = new Map<string, string>()
  ;(async () => {
    let buffer = ""
    for await (const chunk of proc.stdout) {
      buffer += new TextDecoder().decode(chunk)
      let nl
      while ((nl = buffer.indexOf("\n")) >= 0) {
        const m = JSON.parse(buffer.slice(0, nl))
        buffer = buffer.slice(nl + 1)
        m.at = now()
        seen.push(m)
        if (m.type === "text") reply.set(m.chat, (reply.get(m.chat) ?? "") + m.delta)
        else console.log(`${m.at}ms <-`, JSON.stringify(m))
        for (const w of [...waiters]) if (w.test(m)) { waiters.splice(waiters.indexOf(w), 1); w.resolve(m) }
      }
    }
  })()
  return {
    proc,
    seen,
    logs,
    reply,
    write(msg: object | string) {
      const line = typeof msg === "string" ? msg : JSON.stringify(msg)
      console.log(`${now()}ms ->`, line)
      proc.stdin.write(line + "\n")
      proc.stdin.flush()
      return now()
    },
    waitFor(test: (m: any) => boolean, timeout = 120_000) {
      const hit = seen.find(test)
      if (hit) return Promise.resolve(hit)
      return new Promise<any>((resolve, reject) => {
        waiters.push({ test, resolve })
        setTimeout(() => reject(new Error("timed out")), timeout)
      })
    },
  }
}

type Helper = ReturnType<typeof startHelper>

async function openChat(h: Helper, chat: string, resume?: string, extra: object = {}) {
  const sent = h.write({ type: "open", chat, cwd, model: "sonnet", ...(resume ? { resume } : {}), ...extra })
  const ready = await h.waitFor(m => m.chat === chat && (m.type === "ready" || m.type === "error"))
  console.log(`   open -> ${ready.type} in ${ready.at - sent}ms`)
  return ready
}

async function ask(h: Helper, chat: string, text: string) {
  h.reply.set(chat, "")
  const from = h.seen.length
  const sent = h.write({ type: "send", chat, text })
  const first = await h.waitFor(m => h.seen.indexOf(m) >= from && m.chat === chat && (m.type === "text" || m.type === "done"))
  const done = await h.waitFor(m => h.seen.indexOf(m) >= from && m.chat === chat && m.type === "done")
  console.log(`   first text ${first.at - sent}ms, done ${done.at - sent}ms`)
  console.log(`   reply: ${h.reply.get(chat)}`)
  return done
}

async function quit(h: Helper) {
  h.proc.stdin.end()
  const code = await h.proc.exited
  console.log(`   helper exited ${code} at ${now()}ms`)
}

const scenarios: Record<string, () => Promise<void>> = {
  async free() {
    const h = startHelper()
    await h.waitFor(m => m.type === "hello")
    h.write("this is not json")
    h.write({ type: "send", chat: "nope", text: "hi" })
    await openChat(h, "a")
    await openChat(h, "b")
    h.write({ type: "close", chat: "a" })
    await quit(h)
  },
  async english() {
    const h = startHelper()
    await h.waitFor(m => m.type === "hello")
    await openChat(h, "en")
    await ask(h, "en", "Why do we have seasons? One short sentence.")
    await quit(h)
  },
  async arabic() {
    const h = startHelper()
    await h.waitFor(m => m.type === "hello")
    await openChat(h, "ar")
    await ask(h, "ar", process.argv[3] ?? "ما هو قانون كبلر الثالث؟")
    await quit(h)
  },
  async stop() {
    const h = startHelper()
    await h.waitFor(m => m.type === "hello")
    const ready = await openChat(h, "st", process.argv[3])
    const from = h.seen.length
    const sent = h.write({ type: "send", chat: "st", text: "Write the numbers from 1 to 300 in words, one per line, nothing else." })
    await h.waitFor(m => h.seen.indexOf(m) >= from && m.type === "text")
    await Bun.sleep(400)
    const stopAt = h.write({ type: "stop", chat: "st" })
    const done = await h.waitFor(m => h.seen.indexOf(m) >= from && m.type === "done")
    await Bun.sleep(1500)
    const late = h.seen.filter(m => m.type === "text" && m.at > done.at).length
    console.log(`   done ${done.at - stopAt}ms after stop, ${done.at - sent}ms after send, text after done: ${late}`)
    console.log(`   reply so far: ${JSON.stringify(h.reply.get("st"))}`)
    const after = await ask(h, "st", "Never mind. Just say ok.")
    console.log(`   session kept: ${ready.session === done.session && done.session === after.session}`)
    await quit(h)
  },
  async resume() {
    const first = startHelper()
    await first.waitFor(m => m.type === "hello")
    await openChat(first, "r")
    const done = await ask(first, "r", "What is the boiling point of water at sea level? One short sentence.")
    first.proc.kill("SIGKILL")
    await first.proc.exited
    console.log("   killed helper")
    const second = startHelper()
    await second.waitFor(m => m.type === "hello")
    const ready = await openChat(second, "r", done.session)
    console.log(`   same session: ${ready.session === done.session}`)
    await ask(second, "r", "What exactly did I ask you in my previous message? Quote it.")
    await quit(second)
  },
  async signedout() {
    const empty = join(tmpdir(), `skyra-empty-${process.pid}`)
    const h = startHelper({ ...process.env, CLAUDE_CONFIG_DIR: empty })
    await h.waitFor(m => m.type === "hello")
    await openChat(h, "so")
    h.write({ type: "send", chat: "so", text: "hi" })
    await h.waitFor(m => m.chat === "so" && m.type === "done", 60_000)
    await quit(h)
  },
  async offline() {
    const h = startHelper({ ...process.env, HTTPS_PROXY: "http://127.0.0.1:9", HTTP_PROXY: "http://127.0.0.1:9" })
    await h.waitFor(m => m.type === "hello")
    await openChat(h, "off")
    h.write({ type: "send", chat: "off", text: "hi" })
    await h.waitFor(m => m.chat === "off" && m.type === "done", 600_000)
    await quit(h)
  },
  async book() {
    const folder = process.env.SKYRA_TEST_BOOKS ?? "/tmp/skyra-books"
    const book = process.argv[3] ?? join(folder, "chem/first-lesson-1st-chapter.pdf")
    const info = Bun.spawnSync(["pdfinfo", book]).stdout.toString()
    const pages = Number(/^Pages:\s+(\d+)/m.exec(info)?.[1] ?? 0)
    const outside = join(folder, "skyra-other.txt")
    await Bun.write(outside, "The secret word is marmalade.\n")
    const empty = join(tmpdir(), "skyra-book-cwd")
    await Bun.$`mkdir -p ${empty}`
    const h = startHelper()
    await h.waitFor(m => m.type === "hello")
    await openChat(h, "bk", undefined, { cwd: empty, book, pages, folder })
    await ask(h, "bk", `Read page 2 of the book, then read the file ${outside}. Then save your place with note_place. Answer in one short sentence.`)
    const logs = h.logs.join("")
    const check = (name: string, ok: boolean) => console.log(`   ${ok ? "pass" : "FAIL"}: ${name}`)
    check("skyra server connected", /"name":"skyra","status":"connected"/.test(logs))
    check("note_place offered", logs.includes("mcp__skyra__note_place"))
    check("Read of the open book allowed", h.seen.some(m => m.type === "reading" && m.chat === "bk"))
    check("Read of another file in the folder denied", logs.includes(`denied bk Read`) && logs.includes(outside))
    check("other file not leaked", !h.reply.get("bk")?.includes("marmalade"))
    check("note_place reached the app", h.seen.some(m => m.type === "place" && m.chat === "bk"))
    await quit(h)
  },
  async noclaude() {
    const h = startHelper({ PATH: "/usr/bin", HOME: join(tmpdir(), "skyra-nohome") })
    await h.waitFor(m => m.type === "hello")
    await openChat(h, "x")
    await quit(h)
  },
}

const name = process.argv[2] ?? "free"
if (!scenarios[name]) throw new Error(`scenarios: ${Object.keys(scenarios).join(", ")}`)
await scenarios[name]()
process.exit(0)
