import type { ServerWebSocket, WebSocketHandler } from "bun"

export type Seat = { account: string; device: string }
type Socket = ServerWebSocket<Seat>
type Spent = { since: number; bytes: number; frames: number }

const minute = 60_000
const frameSize = 12 * 1024 * 1024
const waitingSize = 2 * frameSize
const bytesPerMinute = 5 * frameSize
const framesPerMinute = 6000
const socketsPerAccount = 8

function frameOf(message: string | Buffer) {
  if (typeof message !== "string") return null
  try {
    const { to, body } = JSON.parse(message)
    return typeof to === "string" && /^[0-9a-f]{16}$/.test(to) && typeof body === "string" ? { to, body } : null
  } catch {
    return null
  }
}

export function relay(now: () => number) {
  const rooms = new Map<string, Map<string, Socket>>()
  const spending = new Map<string, Spent>()

  function spend(account: string, bytes: number) {
    let spent = spending.get(account)
    if (!spent || now() - spent.since >= minute) spending.set(account, (spent = { since: now(), bytes: 0, frames: 0 }))
    spent.bytes += bytes
    spent.frames += 1
    return spent.bytes <= bytesPerMinute && spent.frames <= framesPerMinute
  }

  function admits({ account, device }: Seat) {
    const room = rooms.get(account)
    return spend(account, 0) && (!room || room.has(device) || room.size < socketsPerAccount)
  }

  const isLive = (socket: Socket) => rooms.get(socket.data.account)?.get(socket.data.device) === socket

  function send(socket: Socket, message: object) {
    const text = JSON.stringify(message)
    if (socket.getBufferedAmount() + Buffer.byteLength(text) <= waitingSize) return void socket.send(text)
    leave(socket)
    socket.terminate()
  }

  function tellOthers({ account, device }: Seat, type: "here" | "away") {
    for (const [other, socket] of rooms.get(account) ?? []) if (other !== device) send(socket, { type, device })
  }

  function enter(socket: Socket) {
    const { account, device } = socket.data
    const room = rooms.get(account) ?? new Map<string, Socket>()
    const older = room.get(device)
    rooms.set(account, room.set(device, socket))
    older?.close(4001, "replaced")
    for (const other of room.keys()) if (other !== device) send(socket, { type: "here", device: other })
    tellOthers(socket.data, "here")
  }

  function leave(socket: Socket) {
    if (!isLive(socket)) return
    const room = rooms.get(socket.data.account)!
    room.delete(socket.data.device)
    if (!room.size) rooms.delete(socket.data.account)
    tellOthers(socket.data, "away")
  }

  function drop(socket: Socket, code: number, reason: string) {
    leave(socket)
    socket.close(code, reason)
  }

  function forward(socket: Socket, message: string | Buffer) {
    if (!isLive(socket)) return
    const { account, device } = socket.data
    if (!spend(account, Buffer.byteLength(message))) return drop(socket, 1008, "too_much")
    const frame = frameOf(message)
    if (!frame) return drop(socket, 1008, "bad_frame")
    const target = rooms.get(account)?.get(frame.to)
    if (target) send(target, { from: device, body: frame.body })
    else send(socket, { type: "away", device: frame.to })
  }

  function signOut(account: string, device?: string) {
    for (const socket of [...(rooms.get(account)?.values() ?? [])]) if (!device || socket.data.device === device) drop(socket, 4003, "signed_out")
  }

  const websocket: WebSocketHandler<Seat> = {
    maxPayloadLength: frameSize,
    backpressureLimit: waitingSize,
    idleTimeout: 36,
    sendPings: true,
    open: enter,
    message: forward,
    close: leave,
  }

  return { admits, signOut, websocket }
}
