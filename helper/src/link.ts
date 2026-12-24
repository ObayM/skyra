import { networkInterfaces } from "node:os"
import { parsed } from "./data.ts"

type Heard = { frame(from: string, body: string): void; away(device: string): void; down(): void }
type Socket = WebSocket & { ping(): void; terminate(): void }

const beatEvery = 5_000
const quietFor = 25_000
const deadAfter = 40_000
const firstWait = 1_000
const longestWait = 60_000
const steadyAfter = 10_000
const replaced = 4001
const signedOut = 4003
const flooded = 1008

const networks = () => JSON.stringify(Object.values(networkInterfaces()).flat().filter(address => !address!.internal).map(address => address!.address))

export class Link {
  private token: string | null = null
  private socket: Socket | null = null
  private retry: Timer | null = null
  private wait = firstWait
  private halted = false
  private openedAt = 0
  private heardAt = 0
  private beatAt = Date.now()
  private seen = networks()
  private readonly beating = setInterval(() => this.beat(), beatEvery)

  constructor(
    private readonly server: string,
    private readonly heard: Heard,
  ) {}

  aim(token: string | null) {
    if (token === this.token) return
    this.token = token
    this.renew()
  }

  renew() {
    this.halted = false
    this.wait = firstWait
    this.hangUp()
    this.connect()
  }

  revive() {
    if (this.halted) this.renew()
  }

  send(to: string, body: string) {
    if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify({ to, body }))
  }

  stop() {
    clearInterval(this.beating)
    this.token = null
    this.hangUp()
  }

  private connect() {
    clearTimeout(this.retry ?? undefined)
    this.retry = null
    if (this.socket || this.halted || !this.token) return
    const socket = new WebSocket(`${this.server.replace(/^http/, "ws")}/v1/link`, { headers: { authorization: `Bearer ${this.token}` } } as never) as Socket
    this.socket = socket
    this.heardAt = Date.now()
    this.openedAt = 0
    const mine = (run: (event: any) => void) => (event: any) => {
      if (this.socket !== socket) return
      this.heardAt = Date.now()
      run(event)
    }
    socket.addEventListener("open", mine(() => (this.openedAt = Date.now())))
    socket.addEventListener("message", mine(event => this.hear(event.data)))
    socket.addEventListener("ping" as never, mine(() => {}))
    socket.addEventListener("pong" as never, mine(() => {}))
    socket.addEventListener("error", () => {})
    socket.addEventListener("close", mine(event => this.closed(event.code)))
  }

  private hear(data: string) {
    const frame = parsed(data)
    if (frame?.type === "away") this.heard.away(frame.device)
    else if (typeof frame?.from === "string" && typeof frame.body === "string") this.heard.frame(frame.from, frame.body)
  }

  private closed(code: number) {
    const steady = this.openedAt && Date.now() - this.openedAt > steadyAfter
    this.hangUp()
    this.halted = code === replaced || code === signedOut
    if (this.halted) return
    if (steady) this.wait = firstWait
    if (code === flooded) this.wait = longestWait
    this.retry = setTimeout(() => this.connect(), this.wait * (0.8 + Math.random() * 0.4))
    this.wait = Math.min(this.wait * 2, longestWait)
  }

  private hangUp() {
    clearTimeout(this.retry ?? undefined)
    this.retry = null
    const socket = this.socket
    this.socket = null
    socket?.terminate()
    if (socket) this.heard.down()
  }

  private beat() {
    const now = Date.now()
    const slept = now - this.beatAt > 3 * beatEvery
    const before = this.seen
    this.beatAt = now
    this.seen = networks()
    const moved = this.seen !== before
    if (!this.socket) return void ((slept || moved) && this.connect())
    if (now - this.heardAt > deadAfter) return this.renew()
    if (moved) this.heardAt = Math.min(this.heardAt, now - deadAfter + 2 * beatEvery)
    if (this.socket.readyState === WebSocket.OPEN && (moved || now - this.heardAt > quietFor)) this.socket.ping()
  }
}
