import { isFields } from "./records"
import type { Picture } from "./records"
import type { Store, Synced } from "./store"

export type Files = {
  sha256(bytes: Uint8Array): Promise<string>
  save(name: string, bytes: Uint8Array): Promise<string>
  read(url: string): Promise<Uint8Array>
}
export type Clock = { now(): number; after(ms: number, run: () => void): () => void }
export type State = { phase: "idle" | "syncing" | "offline" | "failed" | "signedOut"; syncedAt: number | null; error?: string }
export type Sync = ReturnType<typeof openSync>
type Options = { store: Store; server: string; token: string; email: string; files: Files; fetch: typeof fetch; clock?: Clock }

const soonAfterChange = 3_000
const whenQuiet = 60_000
const answerWithin = 60_000
const firstWait = 5_000
const longestWait = 300_000

class Offline extends Error {}
class Refused extends Error {
  constructor(readonly status: number) {
    super(`The server answered ${status}`)
  }
}

export const realClock: Clock = {
  now: () => Date.now(),
  after(ms, run) {
    const timer = setTimeout(run, ms)
    return () => clearTimeout(timer)
  },
}

async function syncedFrom(response: Response): Promise<Synced> {
  const body: unknown = await response.json()
  if (!isFields(body) || !Array.isArray(body.changes) || !Number.isSafeInteger(body.cursor)) throw new Offline("Not an answer from Skyra")
  return { changes: body.changes, cursor: body.cursor as number, more: body.more === true }
}

export function openSync({ store, server, token, email, files, fetch, clock = realClock }: Options) {
  const listeners = new Set<(state: State) => void>()
  const unusable = new Set<string>()
  let state: State = { phase: "idle", syncedAt: null }
  let running: Promise<void> | null = null
  let again = false
  let loading = false
  let closed = false
  let hurried = false
  let failures = 0
  let cancel = () => {}

  store.remote.join(email)
  const unwatch = store.watch("outbox", soon)

  function show(next: Partial<State>) {
    if (closed) return
    state = { phase: state.phase, syncedAt: state.syncedAt, ...next }
    for (const listener of [...listeners]) listener(state)
  }

  function plan(ms: number) {
    cancel()
    if (!closed) cancel = clock.after(ms, now)
  }

  function soon() {
    if (running || failures || hurried) return
    hurried = true
    plan(soonAfterChange)
  }

  async function request<Result>(path: string, { type, ...sent }: { method?: string; type?: string; body?: BodyInit }, read: (response: Response) => Promise<Result>) {
    const controller = new AbortController()
    const stop = clock.after(answerWithin, () => controller.abort())
    const headers = { authorization: `Bearer ${token}`, ...(type ? { "content-type": type } : {}) }
    try {
      const response = await fetch(server + path, { ...sent, headers, signal: controller.signal })
      if (!response.ok) throw response.status < 500 ? new Refused(response.status) : new Offline()
      return await read(response)
    } catch (error) {
      throw error instanceof Refused ? error : new Offline()
    } finally {
      stop()
    }
  }

  async function exchange() {
    let sent = store.remote.outgoing()
    let more = true
    while (more || sent.length) {
      const body = JSON.stringify({ since: store.remote.cursor(), changes: sent })
      const answer = await request("/v1/sync", { method: "POST", type: "application/json", body }, syncedFrom)
      if (closed) return
      store.remote.receive(sent, answer)
      more = answer.more
      sent = store.remote.outgoing()
    }
  }

  async function loadPicture(picture: Picture) {
    const bytes = await request(`/v1/blobs/${picture.sha}`, {}, async response => new Uint8Array(await response.arrayBuffer()))
    if ((await files.sha256(bytes)) !== picture.sha) return void unusable.add(picture.sha)
    const kind = picture.path.slice(picture.path.lastIndexOf(".")).toLowerCase()
    const url = await files.save(picture.sha + kind, bytes)
    if (!closed) store.remote.savePicture(picture, url)
  }

  async function sendPhoto({ sha, url }: { sha: string; url: string }) {
    const body = (await files.read(url)) as Uint8Array<ArrayBuffer>
    await request(`/v1/blobs/${sha}`, { method: "PUT", type: "image/jpeg", body }, async () => {})
    if (!closed) store.remote.photoSent(sha)
  }

  async function movePictures() {
    if (loading) return
    loading = true
    try {
      for (const photo of store.remote.unsentPhotos()) {
        if (closed) break
        if (!unusable.has(photo.sha)) await sendPhoto(photo).catch(error => skipRefused(error, 413, photo))
      }
      for (const picture of store.remote.wantedPictures()) {
        if (closed) break
        if (!unusable.has(picture.sha)) await loadPicture(picture).catch(error => skipRefused(error, 404, picture))
      }
    } catch (error) {
      fail(error)
    } finally {
      loading = false
    }
  }

  function skipRefused(error: unknown, status: number, { sha }: { sha: string }) {
    if (!(error instanceof Refused) || error.status !== status) throw error
    unusable.add(sha)
  }

  function fail(error: unknown) {
    if (error instanceof Refused && error.status === 401) {
      show({ phase: "signedOut" })
      close()
      return
    }
    show(error instanceof Offline ? { phase: "offline" } : { phase: "failed", error: String(error) })
    plan(Math.min(firstWait * 2 ** failures, longestWait))
    failures++
  }

  async function run() {
    again = true
    while (again && !closed) {
      again = false
      hurried = false
      show({ phase: "syncing" })
      try {
        await exchange()
        failures = 0
        show({ phase: "idle", syncedAt: clock.now() })
        plan(whenQuiet)
        void movePictures()
      } catch (error) {
        fail(error)
      }
    }
    running = null
  }

  function now(): Promise<void> {
    if (closed) return Promise.resolve()
    if (running) again = true
    else {
      cancel()
      running = Promise.resolve().then(run)
    }
    return running!
  }

  function close() {
    closed = true
    cancel()
    unwatch()
  }

  return {
    now,
    close,
    get state() {
      return state
    },
    onState(listener: (state: State) => void) {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    },
  }
}
