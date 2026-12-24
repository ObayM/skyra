import { Database } from "bun:sqlite"
import { mkdirSync, readFileSync, realpathSync, statSync } from "node:fs"
import { hostname } from "node:os"
import { basename, dirname, join } from "node:path"
import nacl from "../vendor/nacl.js"
import { agentsAtFirst, greeted } from "./agents.ts"
import { checked } from "./asks.ts"
import { Child } from "./child.ts"
import { apiData } from "./data.ts"
import { Lessons } from "./lessons.ts"
import { Link } from "./link.ts"
import { markKey, readHost, readToken, type Phone } from "./phones.ts"
import { readApiConfig } from "./providers/apiconfig.ts"
import { subjectIds } from "./subjects.ts"
import { hostEnd, type AgentId, type HostMessage, type PhoneMessage } from "./wire.ts"

type Desk = { key: string; end: ReturnType<typeof hostEnd>; lessons: Lessons }
type Setup = { dir: string; server: string; command: string[]; idle?: number }

const idleFor = 10 * 60_000
const lookEvery = 1_000
const biggestPicture = 6 * 1024 * 1024
const deviceId = /^[0-9a-f]{16}$/

const log = (...parts: unknown[]) => console.error("[host]", ...parts)
const keyFrom = (text: string) => new Uint8Array(Buffer.from(text, "base64url"))
const isPhone = (phone: Phone) => deviceId.test(phone?.device) && typeof phone.key === "string" && keyFrom(phone.key).length === nacl.box.publicKeyLength

function lockFolder(dir: string) {
  mkdirSync(dir, { recursive: true })
  const lock = new Database(join(dir, "host.lock"))
  try {
    lock.run("BEGIN EXCLUSIVE")
    return lock
  } catch {
    lock.close()
    throw new Error("another host has this data folder")
  }
}

// Polled, because Bun's fs.watch names only the temporary file when one is renamed into place.
function changes(path: string) {
  const stamp = () => {
    const file = statSync(path, { throwIfNoEntry: false })
    return file ? `${file.ino} ${file.mtimeMs} ${file.size}` : ""
  }
  let last = stamp()
  return () => last !== (last = stamp())
}

function pictureIn(dir: string, src: string) {
  try {
    const figures = realpathSync(join(dir, "figures"))
    const path = realpathSync(join(figures, basename(src)))
    return dirname(path) === figures && statSync(path).size <= biggestPicture ? readFileSync(path).toString("base64") : null
  } catch {
    return null
  }
}

export function startHost({ dir, server, command, idle = idleFor }: Setup) {
  const lock = lockFolder(dir)
  const desks = new Map<string, Desk>()
  const wantKey = new Set<string>()
  let agents = agentsAtFirst(dir)
  let secret = ""
  let resting: Timer | undefined

  const child = new Child(command, dir, fromAgent, () => desks.forEach(({ lessons }) => lessons.childEnded()))
  const link = new Link(server, {
    frame: fromPhone,
    away: device => desks.get(device)?.lessons.outbox.pause(),
    down: () => desks.forEach(({ lessons }) => lessons.outbox.pause()),
  })
  const about = () => ({ name: hostname().slice(0, 40), agents, subjects: subjectIds(dir) })

  function restLater() {
    clearTimeout(resting)
    resting = setTimeout(() => [...desks.values()].some(({ lessons }) => lessons.replying) || child.stop(), idle)
  }

  function toAgent(line: object) {
    child.write(line)
    restLater()
  }

  function fromAgent(message: any) {
    if (message?.type === "hello") return greet(message.providers)
    if (message?.type === "models") return meet({ ...agents, [message.provider]: { ...agents[message.provider as AgentId], models: message.models } })
    if (typeof message?.chat !== "string") return
    desks.get(message.chat.slice(0, 16))?.lessons.hear(message.chat.slice(17), message)
    if (message.type === "done") restLater()
  }

  function greet(providers: any[]) {
    const before = agents
    meet(greeted(agents, providers))
    const back = providers.map(({ id }) => id as AgentId).filter(id => agents[id].status === "ready" && !["ready", "checking"].includes(before[id].status))
    for (const id of back) desks.forEach(({ lessons }) => lessons.signedIn(id))
  }

  function meet(next: typeof agents) {
    if (JSON.stringify(next) === JSON.stringify(agents)) return
    agents = next
    for (const device of desks.keys()) tell(device, { type: "agents", agents })
  }

  function tell(device: string, message: HostMessage) {
    const body = desks.get(device)?.end.seal(message)
    if (body) link.send(device, body)
  }

  function fromPhone(device: string, body: string) {
    const desk = desks.get(device)
    const heard = desk?.end.open(body)
    if (!desk || !heard) return
    if ("answer" in heard) return link.send(device, heard.answer)
    if (heard.fresh) {
      desk.lessons.outbox.pause()
      tell(device, { type: "agents", agents })
      passKey(device)
    }
    const message = checked(heard.message)
    if (message) answer(device, desk.lessons, message)
  }

  function passKey(device: string) {
    const config = wantKey.has(device) ? readApiConfig(join(dir, "api.json")) : null
    if (config) tell(device, { type: "key", ...config })
  }

  function answer(device: string, lessons: Lessons, message: PhoneMessage) {
    if (message.type === "open") return lessons.open(message)
    if (message.type === "send") return lessons.send(message)
    if (message.type === "steer") return lessons.steer(message)
    if (message.type === "stop") return lessons.stop(message.chat)
    if (message.type === "plan") return lessons.plan(message.chat, message.plan)
    if (message.type === "close") return lessons.close(message.chat)
    if (message.type === "title") return lessons.title(message)
    if (message.type === "ack") return lessons.outbox.ack(message.chat, message.seq)
    if (message.type === "resume") return lessons.outbox.resume(message.chats)
    if (message.type === "key_kept") return markKey(dir, device, "kept")
    const data = pictureIn(dir, message.src)
    tell(device, data ? { type: "picture", id: message.id, mime: message.src.endsWith(".jpg") ? "image/jpeg" : "image/png", data } : { type: "picture", id: message.id, missing: true })
  }

  function leave(device: string) {
    desks.get(device)?.lessons.end()
    desks.delete(device)
  }

  function seat({ device, key }: Phone, secretKey: Uint8Array) {
    const lessons = new Lessons(device, dir, toAgent, message => tell(device, message))
    desks.set(device, { key, end: hostEnd(nacl, keyFrom(key), secretKey, about), lessons })
  }

  function readPhones() {
    const host = readHost(dir)
    const phones = host?.phones.filter(isPhone) ?? []
    const same = host?.secretKey === secret
    for (const [device, { key }] of desks) if (!same || !phones.some(phone => phone.device === device && phone.key === key)) leave(device)
    for (const phone of phones) if (!desks.has(phone.device)) seat(phone, keyFrom(host!.secretKey))
    secret = host?.secretKey ?? ""
    wantKey.clear()
    for (const { device, apiKey } of phones) if (apiKey === "asked") wantKey.add(device)
    wantKey.forEach(passKey)
    aim()
  }

  function aim() {
    link.aim(desks.size ? readToken(dir) : null)
  }

  const phonesChanged = changes(join(dir, "host.json"))
  const accountChanged = changes(join(dir, "account.json"))
  const watching = setInterval(() => {
    if (phonesChanged()) readPhones()
    if (!accountChanged()) return
    aim()
    link.revive()
  }, lookEvery)
  readPhones()

  return {
    stop() {
      clearInterval(watching)
      link.stop()
      for (const device of [...desks.keys()]) leave(device)
      clearTimeout(resting)
      child.stop()
      lock.close()
    },
  }
}

if (import.meta.main) {
  const script = process.env.SKYRA_FAKE === "1" ? "fake.ts" : "main.ts"
  try {
    const host = startHost({
      dir: apiData(),
      server: process.env.SKYRA_SERVER || "https://skyra.obayy.dev",
      command: [process.execPath, join(import.meta.dir, script)],
    })
    for (const signal of ["SIGINT", "SIGTERM"] as const) process.on(signal, () => (host.stop(), process.exit(0)))
    const updated = changes(import.meta.path)
    setInterval(() => updated() && (host.stop(), process.exit(1)), idleFor / 60)
    log("started")
  } catch (error) {
    log((error as Error).message)
    process.exit(1)
  }
}
