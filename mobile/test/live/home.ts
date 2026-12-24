import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { startHost } from "../../../helper/src/host.ts"
import nacl from "../../../helper/vendor/nacl.js"
import { startServer } from "../../../server/test/devices.ts"
import type { Database } from "../../src/data/database"
import { openStore } from "../../src/data/store"
import { openSync } from "../../src/data/sync"
import { openBooks, type Cellar } from "../../src/live/books"
import { openLibrary } from "../../src/live/library"
import { craft } from "../../../helper/src/mathlydesk.ts"
import { openKeyRing } from "../../src/live/key"
import type { Key, Vault } from "../../src/live/key"
import { openLink } from "../../src/live/link"
import type { Socket } from "../../src/live/link"
import { openLive } from "../../src/live/live"
import { memoryFiles } from "../data/account"
import { bunDatabase } from "../data/bun"

export const base64url = (bytes: Uint8Array) => Buffer.from(bytes).toString("base64url")
const hex = (bytes: Uint8Array) => Buffer.from(bytes).toString("hex")
const helper = join(import.meta.dir, "../../../helper/src/fake.ts")
const load = () => require("../../../helper/src/pocket.ts")
const cleanups: (() => void)[] = []

export const cleanUp = () => cleanups.splice(0).reverse().forEach(clean => clean())

export async function until(what: string, test: () => unknown, within = 8_000) {
  const end = Date.now() + within
  while (!test()) {
    if (Date.now() > end) throw new Error(`waited too long for ${what}`)
    await Bun.sleep(5)
  }
}

export async function openHome({ speed = 20 } = {}) {
  const blobs = mkdtempSync(join(tmpdir(), "skyra-blobs-"))
  const started = startServer({ now: Date.now, blobs })
  const { server, call, url, signIn } = started
  const laptop = await signIn("a@b.co", "laptop")
  const mine = await signIn("a@b.co", "phone")
  const dir = mkdtempSync(join(tmpdir(), "skyra-live-"))
  cleanups.push(() => [dir, blobs].forEach(folder => rmSync(folder, { recursive: true, force: true })), () => server.stop(true))
  const computer = nacl.box.keyPair()
  const keys = nacl.box.keyPair()
  const subject = { id: "s1", name: "Physics", created: "2026-12-01T00:00:00.000Z" }
  const folder = join(dir, "books")
  mkdirSync(folder)
  writeFileSync(join(dir, "account.json"), JSON.stringify({ token: laptop.token, email: "a@b.co" }))
  writeFileSync(join(dir, "subjects.json"), JSON.stringify({ subjects: [{ ...subject, folder }] }))
  writeFileSync(join(dir, "host.json"), JSON.stringify({ publicKey: base64url(computer.publicKey), secretKey: base64url(computer.secretKey), phones: [{ device: mine.id, name: "phone", key: base64url(keys.publicKey), at: "" }] }))

  let host: ReturnType<typeof startHost> | null = null
  const wake = () => void (host = startHost({ dir, server: url(""), command: [process.execPath, "--preload", join(import.meta.dir, "fast.ts"), helper, String(speed)] }))
  const sleep = () => {
    host?.stop()
    host = null
  }
  cleanups.push(sleep)

  const post = async (body: object, token = laptop.token) => (await call("POST", "/v1/sync", body, token)).body
  await post({ since: 0, changes: [{ kind: "subject", id: subject.id, at: Date.now(), data: { name: subject.name, created: subject.created } }] })

  async function phone({ db = bunDatabase(), language = "en", key, vault = new Map<string, string | null>(), mathly = "http://127.0.0.1:9" }: { db?: Database; language?: string; key?: Key; vault?: Map<string, string | null>; mathly?: string } = {}) {
    if (key) vault.set("key", JSON.stringify(key))
    const sockets: Socket[] = []
    const reach = { on: true, wifi: false }
    const store = openStore(db)
    const files = memoryFiles()
    const sync = openSync({ store, server: url(""), token: mine.token, email: "a@b.co", files, fetch })
    await sync.now()
    const link = openLink({
      server: url(""),
      account: { token: mine.token, host: laptop.id, hostKey: hex(computer.publicKey), secretKey: hex(keys.secretKey) },
      nacl,
      fetch,
      dial(address, headers) {
        const socket = new WebSocket(reach.on ? address : "ws://127.0.0.1:1", { headers } as never) as unknown as Socket
        sockets.push(socket)
        return socket
      },
    })
    const heard: any[] = []
    const photos = new Map<string, any>()
    const said = new Map<string, string>()
    const { deliver } = link.talk
    link.talk.deliver = message => {
      said.set(message.id, message.text)
      if ("photo" in message) photos.set(message.id, message.photo)
      deliver(message)
    }
    link.onHeard(message => heard.push(message))
    const brought = new Map<string, string>()
    const cellar: Cellar = {
      has: sha => (brought.has(sha) ? sha : null),
      async bring(sha) {
        const response = await fetch(url(`/v1/blobs/${sha}`), { headers: { authorization: `Bearer ${mine.token}` } })
        if (!response.ok) throw new Error("the phone could not download it")
        brought.set(sha, await response.text())
        fetches.push(sha)
        return sha
      },
      text: async sha => brought.get(sha)!,
      base64: async sha => btoa(brought.get(sha)!),
    }
    const pagesOf = (sha: string) => brought.get(sha)!.split("\f")
    const reader = {
      count: async (sha: string) => pagesOf(sha).length,
      draw: async (sha: string, numbers: number[]) => numbers.map(number => btoa(pagesOf(sha)[number - 1]!)),
      texts: async (sha: string, first: number, last: number) => pagesOf(sha).slice(first - 1, last),
    }
    const fetches: string[] = []
    const opens: string[] = []
    const safe: Vault = { read: name => vault.get(name) ?? null, write: (name, value) => void vault.set(name, value) }
    const library = openLibrary({ store, vault: safe, craft, origin: mathly, browse: address => void opens.push(address) })
    const ring = openKeyRing({ store, vault: safe, mathly: library.mathly, shelf: openBooks({ store, cellar, reader, onFreeWifi: () => reach.wifi }), load })
    const live = openLive({ store, link, spare: ring.spare, language: () => language, readFile: url => Buffer.from(files.saved.get(url.slice("file:///pictures/".length))!).toString("base64") })
    link.foreground()
    const opened = {
      db,
      store,
      sync,
      link,
      live,
      keys: ring,
      library,
      opens,
      vault,
      heard,
      photos: () => [...photos.values()],
      async photo(bytes: string) {
        const data = Buffer.from(bytes, "base64")
        const sha = await files.sha256(data)
        return store.keepPhoto({ sha, size: data.length, url: await files.save(`${sha}.jpg`, data) })
      },
      said: () => [...said.values()],
      events: () => heard.filter(message => message.type === "event"),
      cut: () => sockets.at(-1)?.close(),
      fetches,
      wifi: () => void (reach.wifi = true),
      reach(on: boolean) {
        reach.on = on
        if (!on) sockets.at(-1)?.close()
      },
      kill() {
        link.background()
        sync.close()
      },
    }
    cleanups.push(opened.kill)
    return opened
  }

  return { ...started, dir, subject: { ...subject, folder }, laptop, mine, post, wake, sleep, phone }
}

export async function records(home: { post(body: object): Promise<any> }) {
  const found = new Map<string, any>()
  for (let since = 0, more = true; more; ) {
    const answer = await home.post({ since, changes: [] })
    for (const change of answer.changes) found.set(`${change.kind}/${change.id}`, change)
    since = answer.cursor
    more = answer.more
  }
  const of = (kind: string) => [...found.values()].filter(change => change.kind === kind && !change.deleted)
  return { of, messagesOf: (chat: string) => of("message").filter(({ data }) => data.chat === chat).map(({ id, data }) => ({ id, ...data.message })).sort((a, b) => a.pos - b.pos) }
}
