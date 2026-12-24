import { phoneEnd } from "../../../helper/src/wire.ts"
import type { Agents, HostMessage, Nacl, PhoneMessage } from "../../../helper/src/wire.ts"
import { realClock } from "../data/sync"
import type { Clock } from "../data/sync"
import type { Reliable, Talk } from "./shape"

export type Socket = {
  send(text: string): void
  close(): void
  onopen: ((event: any) => void) | null
  onmessage: ((event: any) => void) | null
  onclose: ((event: any) => void) | null
  onerror: ((event: any) => void) | null
}
export type LinkState = { phase: "connecting" | "ready" | "away" | "signedOut"; name: string; agents: Agents | null; subjects: string[] }
export type Link = ReturnType<typeof openLink>
type Account = { token: string; host: string; hostKey: string; secretKey: string }
type Options = { server: string; account: Account; nacl: Nacl; dial: (url: string, headers: Record<string, string>) => Socket; fetch: typeof fetch; clock?: Clock }

const answerWithin = 5_000
const quietFor = 30_000
const firstWait = 1_000
const longestWait = 60_000
const mostChats = 200
const replaced = 4001
const signedOut = 4003
const refused = 1008

const fromHex = (text: string) => Uint8Array.from(text.match(/../g) ?? [], byte => parseInt(byte, 16))

export function openLink({ server, account, nacl, dial, fetch, clock = realClock }: Options) {
  const end = phoneEnd(nacl, fromHex(account.hostKey), fromHex(account.secretKey))
  const headers = { authorization: `Bearer ${account.token}` }
  const listeners = new Set<(state: LinkState) => void>()
  const hearers = new Set<(message: HostMessage) => void>()
  const cursors = new Map<string, number>()
  const acked = new Map<string, number>()
  const untaken = new Map<string, Reliable>()
  const sent = new Set<string>()
  let state: LinkState = { phase: "connecting", name: "", agents: null, subjects: [] }
  let socket: Socket | null = null
  let welcomed = false
  let paused = true
  let failures = 0
  let missed = 0
  let cancel = () => {}
  let cancelExpecting: (() => void) | null = null

  function show(next: Partial<LinkState>) {
    state = { ...state, ...next }
    for (const listener of [...listeners]) listener(state)
  }

  function plan(ms: number, run: () => void) {
    cancel()
    cancel = clock.after(ms, run)
  }

  function rest() {
    cancel()
    cancelExpecting?.()
    cancelExpecting = null
    welcomed = false
    const old = socket
    socket = null
    old?.close()
  }

  function connect() {
    rest()
    if (state.phase === "away") show({ phase: "connecting" })
    let opened = false
    const mine = (socket = dial(`${server.replace(/^http/, "ws")}/v1/link`, headers))
    plan(answerWithin * 3, () => dropped(0, opened))
    mine.onopen = () => {
      if (mine !== socket) return
      opened = true
      greet()
    }
    mine.onmessage = event => mine === socket && read(event.data)
    mine.onclose = event => mine === socket && dropped(event.code, opened)
    mine.onerror = () => {}
  }

  function dropped(code: number, opened: boolean) {
    rest()
    if (code === signedOut) return show({ phase: "signedOut" })
    show({ phase: code === replaced ? "away" : "connecting" })
    if (code === replaced) return
    plan(code === refused ? longestWait : Math.min(firstWait * 2 ** failures++, longestWait), connect)
    if (!opened) void checkToken()
  }

  async function checkToken() {
    const response = await fetch(`${server}/v1/me`, { headers }).catch(() => null)
    if (response?.status !== 401) return
    rest()
    show({ phase: "signedOut" })
  }

  const write = (body: string) => socket!.send(JSON.stringify({ to: account.host, body }))

  function greet() {
    cancelExpecting?.()
    cancelExpecting = null
    welcomed = false
    write(end.hello())
    plan(answerWithin, unanswered)
  }

  function unanswered() {
    show({ phase: "away" })
    if (++missed % 2) return greet()
    rest()
    plan(Math.min(firstWait * 2 ** failures++, longestWait), connect)
  }

  function read(text: string) {
    const frame = JSON.parse(text)
    if (frame.type === "away" && frame.device === account.host) return hostLeft()
    if (frame.type === "here" && frame.device === account.host) return greet()
    if (frame.from !== account.host) return
    const message = end.open(frame.body)
    if (!message) return
    plan(quietFor, greet)
    if (message.type === "welcome") return welcome(message)
    if (message.type === "agents") return show({ agents: message.agents })
    if (message.type === "took") taken(message.id)
    for (const hear of [...hearers]) hear(message)
  }

  function hostLeft() {
    welcomed = false
    cancel()
    show({ phase: "away" })
  }

  function welcome({ name, agents, subjects }: { name: string; agents: Agents; subjects: string[] }) {
    welcomed = true
    failures = 0
    missed = 0
    post({ type: "resume", chats: [...cursors].slice(-mostChats).map(([chat, after]) => ({ chat, after })) })
    for (const message of untaken.values()) deliver(message)
    show({ phase: "ready", name, agents, subjects })
  }

  function post(message: PhoneMessage) {
    const body = welcomed ? end.seal(message) : null
    if (body) write(body)
    return !!body
  }

  function deliver(message: Reliable) {
    untaken.set(message.id, message)
    if (!post(message)) return
    sent.add(message.id)
    cancelExpecting ??= clock.after(answerWithin, greet)
  }

  function taken(id: string) {
    untaken.delete(id)
    if (untaken.size) return
    cancelExpecting?.()
    cancelExpecting = null
  }

  const talk: Talk = {
    host: account.host,
    phase: () => state.phase,
    post,
    deliver,
    withdraw(id) {
      const waiting = untaken.has(id)
      taken(id)
      return waiting && !sent.has(id)
    },
    follow: (chat, heard) => {
      cursors.set(chat, heard)
      acked.set(chat, heard)
    },
    saved(chat, seq) {
      cursors.set(chat, seq)
      if (acked.get(chat) !== seq && post({ type: "ack", chat, seq })) acked.set(chat, seq)
    },
  }

  return {
    talk,
    post,
    get state() {
      return state
    },
    onState(listener: (state: LinkState) => void) {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    },
    onHeard(hear: (message: HostMessage) => void) {
      hearers.add(hear)
      return () => void hearers.delete(hear)
    },
    foreground() {
      if (state.phase === "signedOut") return
      if (paused || !socket) {
        paused = false
        failures = 0
        connect()
      } else if (welcomed) greet()
    },
    background() {
      paused = true
      rest()
    },
  }
}
