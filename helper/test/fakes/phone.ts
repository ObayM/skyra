import { createHmac } from "node:crypto"
import { existsSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { startServer } from "../../../server/test/devices.ts"
import { startHost } from "../../src/host.ts"
import { Phones } from "../../src/phones.ts"
import { qrOf } from "../../src/qr.ts"
import { phoneEnd, type HostMessage, type PhoneMessage, type Welcome } from "../../src/wire.ts"
import nacl from "../../vendor/nacl.js"
import { collector, tempDir } from "./kit.ts"

const base64url = (bytes: Uint8Array) => Buffer.from(bytes).toString("base64url")
const command = (script: string) => [process.execPath, join(import.meta.dir, script)]
const ending: (() => void)[] = []

export const fakeAgent = command("../../src/fake.ts")
export const recorder = command("lines.ts")
export const endDesks = () => ending.splice(0).reverse().forEach(end => end())

export async function openDesk({ agent = recorder, idle }: { agent?: string[]; idle?: number } = {}) {
  const server = startServer()
  const address = server.url("").replace(/\/$/, "")
  const { token, id } = await server.signIn("a@b.co")
  const dir = tempDir("host-")
  writeFileSync(join(dir, "account.json"), JSON.stringify({ token }))
  const links: string[] = []
  const phones = new Phones(dir, address, 5, text => (links.push(text), qrOf(text)))
  const host = startHost({ dir, server: address, command: agent, idle })
  ending.push(() => void server.server.stop(true), () => host.stop())

  async function pair() {
    const { publicKey, secretKey } = nacl.box.keyPair()
    const before = links.length
    const pairing = phones.pair(() => {})
    while (links.length === before) await Bun.sleep(2)
    const parts = Object.fromEntries(new URL(links.at(-1)!).searchParams)
    const proof = createHmac("sha256", Buffer.from(parts.secret, "base64url")).update(publicKey).digest("base64url")
    const claimed = (await server.call("POST", "/v1/pair/claim", { code: parts.code, name: "Pixel", key: base64url(publicKey), proof })).body
    await pairing
    return phoneAt(address, claimed.token, claimed.device, id, Buffer.from(parts.key, "base64url"), secretKey)
  }

  const written = join(dir, "lines.jsonl")
  const lines = (): any[] => (existsSync(written) ? readFileSync(written, "utf8").split("\n").slice(0, -1).map(line => JSON.parse(line)) : [])
  return { ...server, address, token, id, dir, phones, host, pair, lines, linesOf: (type: string) => lines().filter(line => line.type === type) }
}

export async function joined(options: Parameters<typeof openDesk>[0] = {}) {
  const desk = await openDesk(options)
  const phone = await desk.pair()
  const welcome = await phone.join()
  return { desk, phone, welcome }
}

export function phoneAt(address: string, token: string, device: string, host: string, hostKey: Uint8Array, secretKey: Uint8Array) {
  const end = phoneEnd(nacl, new Uint8Array(hostKey), secretKey)
  const heard = collector()
  const raw: string[] = []
  const sent: string[] = []
  let socket: WebSocket | null = null

  const put = (body: string) => (sent.push(body), socket!.send(JSON.stringify({ to: host, body })))
  const say = (message: PhoneMessage) => put(end.seal(message)!)

  async function dial() {
    socket = new WebSocket(`${address.replace("http", "ws")}/v1/link`, { headers: { authorization: `Bearer ${token}` } } as never)
    socket.onmessage = ({ data }) => {
      const frame = JSON.parse(data)
      if (frame.type) return heard.emit({ type: "relay", state: frame.type, device: frame.device })
      raw.push(frame.body)
      const message = end.open(frame.body)
      if (message) heard.emit(message)
    }
    await new Promise((resolve, reject) => ((socket!.onopen = resolve), (socket!.onerror = reject)))
  }

  async function greet(after: { chat: string; after: number }[] = [], most = 40): Promise<Welcome> {
    for (let tries = 0; tries < most; tries++) {
      const before = heard.events.length
      put(end.hello())
      for (let waits = 0; waits < 50; waits++) {
        const welcome = heard.events.slice(before).find(message => message.type === "welcome")
        if (welcome) return say({ type: "resume", chats: after }), welcome
        await Bun.sleep(5)
      }
    }
    throw new Error("no welcome")
  }

  const events = (chat: string) => heard.events.filter((message): message is Extract<HostMessage, { type: "event" }> => message.type === "event" && message.chat === chat)
  return {
    device,
    token,
    heard,
    raw,
    sent,
    put,
    say,
    dial,
    greet,
    events,
    hangUp: () => socket!.close(),
    async join() {
      await dial()
      const welcome = await greet()
      await heard.waitFor(message => message.type === "agents")
      return welcome
    },
    text: (chat: string) => events(chat).map(({ event }) => (event.type === "text" ? event.delta : "")).join(""),
    done: (chat: string, times = 1) => until(() => events(chat).filter(({ event }) => event.type === "done").length >= times),
  }
}

export async function until(test: () => unknown, timeout = 10_000) {
  const start = Date.now()
  while (!(await test())) {
    if (Date.now() - start > timeout) throw new Error(`waited too long for ${test}`)
    await Bun.sleep(10)
  }
}

export const opening = (chat = "c1", extra: object = {}): PhoneMessage =>
  ({ type: "open", chat, subject: "", provider: "claude", model: "sonnet", effort: "low", language: "en", notation: "latin", guess: true, pronouns: "", ...extra }) as PhoneMessage

export const sending = (text: string, id = crypto.randomUUID(), chat = "c1"): PhoneMessage => ({ type: "send", chat, id, text, language: "en", notation: "latin" })
