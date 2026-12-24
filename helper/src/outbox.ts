import type { AgentEvent, HostMessage } from "./wire.ts"

type Kept = { seq: number; event: AgentEvent; size: number }
type Lane = { seq: number; sent: number; dropped: number; skipping: boolean; kept: Kept[]; text: string; timer: Timer | null }

const joinFor = 80
const mostLanes = 200
const mostKept = 20 * 1024 * 1024
const mostUnacked = 4 * 1024 * 1024

export class Outbox {
  private lanes = new Map<string, Lane>()
  private flowing = false
  private size = 0
  private highest = 0

  constructor(
    private readonly tell: (message: HostMessage) => void,
    private readonly replying: (chat: string) => boolean,
  ) {}

  begin(chat: string) {
    this.laneOf(chat)
  }

  say(chat: string, event: AgentEvent) {
    const lane = this.laneOf(chat)
    if (lane.skipping && event.type !== "done") return
    lane.skipping = false
    if (event.type !== "text") {
      this.flush(chat, lane)
      return this.keep(chat, lane, event)
    }
    lane.text += event.delta
    lane.timer ??= setTimeout(() => this.flush(chat, lane), joinFor)
  }

  ack(chat: string, seq: number) {
    const lane = this.lanes.get(chat)
    if (!lane) return
    this.forget(lane, kept => kept.seq <= seq)
    this.pump()
  }

  resume(chats: { chat: string; after: number }[]) {
    const after = new Map(chats.map(item => [item.chat, item.after]))
    this.highest = Math.max(this.highest, ...after.values())
    for (const chat of after.keys()) if (!this.lanes.has(chat)) this.tell({ type: "lost", chat })
    for (const [chat, lane] of this.lanes) {
      const seen = after.get(chat) ?? 0
      if (lane.dropped > seen) this.tell({ type: "lost", chat })
      lane.dropped = 0
      lane.sent = 0
      this.forget(lane, kept => kept.seq <= seen)
    }
    this.flowing = true
    this.pump()
  }

  pause() {
    this.flowing = false
  }

  clear() {
    for (const lane of this.lanes.values()) clearTimeout(lane.timer ?? undefined)
    this.lanes.clear()
    this.flowing = false
    this.size = 0
  }

  private laneOf(chat: string) {
    const lane = this.lanes.get(chat) ?? { seq: Math.max(Date.now(), this.highest), sent: 0, dropped: 0, skipping: false, kept: [], text: "", timer: null }
    this.lanes.delete(chat)
    this.lanes.set(chat, lane)
    if (this.lanes.size > mostLanes) this.evict()
    return lane
  }

  private evict() {
    const [chat, lane] = this.lanes.entries().next().value!
    clearTimeout(lane.timer ?? undefined)
    this.forget(lane, () => true)
    this.lanes.delete(chat)
  }

  private flush(chat: string, lane: Lane) {
    clearTimeout(lane.timer ?? undefined)
    lane.timer = null
    const delta = lane.text
    lane.text = ""
    if (delta) this.keep(chat, lane, { type: "text", delta })
  }

  private keep(chat: string, lane: Lane, event: AgentEvent) {
    const size = Buffer.byteLength(JSON.stringify(event))
    lane.kept.push({ seq: ++lane.seq, event, size })
    this.size += size
    while (this.size > mostKept) this.lose()
    this.pump()
  }

  private lose() {
    const [chat, lane] = this.lanes.entries().find(([, lane]) => lane.kept.length)!
    this.forget(lane, () => true)
    lane.skipping = this.replying(chat)
    if (this.flowing) this.tell({ type: "lost", chat })
    else lane.dropped = lane.seq
  }

  private forget(lane: Lane, gone: (kept: Kept) => boolean) {
    for (const kept of lane.kept) if (gone(kept)) this.size -= kept.size
    lane.kept = lane.kept.filter(kept => !gone(kept))
  }

  private pump() {
    if (!this.flowing) return
    let unacked = 0
    for (const lane of this.lanes.values()) for (const kept of lane.kept) if (kept.seq <= lane.sent) unacked += kept.size
    for (const [chat, lane] of this.lanes) {
      for (const kept of lane.kept) {
        if (kept.seq <= lane.sent) continue
        if (unacked && unacked + kept.size > mostUnacked) return
        this.tell({ type: "event", chat, seq: kept.seq, event: kept.event })
        lane.sent = kept.seq
        unacked += kept.size
      }
    }
  }
}
