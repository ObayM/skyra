type Release = { version: string; build: number; sha256: string }
type Memory = { askedAt: number; release: Release | null; spoiled?: string }

export type Update = { phase: "current" | "checking" | "failed" } | { phase: "waiting" | "downloading" | "ready"; version: string }

export type Shelf = {
  has(sha256: string): boolean
  download(sha256: string, url: string, headers: Record<string, string>): Promise<boolean>
  install(sha256: string): Promise<void>
  clear(except?: string): void
}

type Options = {
  build: number
  server: string
  token: string
  fetch: typeof fetch
  onFreeWifi: () => boolean
  shelf: Shelf
  memory: { read(): string | null; write(text: string): void }
  now?: () => number
}

const askAgainAfter = 4 * 60 * 60_000

function releaseFrom(body: any): Release {
  const { version, build, sha256 } = body ?? {}
  if (typeof version !== "string" || !Number.isSafeInteger(build) || !/^[0-9a-f]{64}$/.test(sha256)) throw new Error("Not a release")
  return { version, build, sha256 }
}

export function openUpdates({ build, server, token, fetch, onFreeWifi, shelf, memory, now = Date.now }: Options) {
  const listeners = new Set<(update: Update) => void>()
  const headers = { authorization: `Bearer ${token}` }
  let update: Update = { phase: "checking" }
  let running: Promise<void> | null = null

  function show(next: Update) {
    update = next
    for (const listener of [...listeners]) listener(update)
  }

  const recall = (): Memory => JSON.parse(memory.read() ?? "null") ?? { askedAt: 0, release: null }
  const remember = (known: Memory) => memory.write(JSON.stringify(known))
  const isNewer = (release: Release | null): release is Release => !!release && release.build > build

  async function ask() {
    const response = await fetch(`${server}/v1/app/android`, { headers })
    if (response.status === 404) return null
    if (!response.ok) throw new Error(`The server answered ${response.status}`)
    return releaseFrom(await response.json())
  }

  async function refresh(asked: boolean) {
    const known = recall()
    const age = now() - known.askedAt
    if (!asked && age >= 0 && age < askAgainAfter) return known
    if (!("version" in update)) show({ phase: "checking" })
    try {
      const release = await ask()
      const fresh = { askedAt: now(), release, spoiled: asked ? undefined : known.spoiled }
      remember(fresh)
      return fresh
    } catch (error) {
      if (isNewer(known.release)) return known
      throw error
    }
  }

  async function run(asked: boolean) {
    const known = await refresh(asked)
    const { release } = known
    if (!isNewer(release)) {
      shelf.clear()
      return show({ phase: "current" })
    }
    const { version, sha256 } = release
    shelf.clear(sha256)
    if (shelf.has(sha256)) return show({ phase: "ready", version })
    if (known.spoiled === sha256) return show({ phase: "failed" })
    if (!onFreeWifi()) return show({ phase: "waiting", version })
    show({ phase: "downloading", version })
    if (await shelf.download(sha256, `${server}/v1/app/android/apk`, headers)) return show({ phase: "ready", version })
    remember({ ...known, spoiled: sha256 })
    show({ phase: "failed" })
  }

  function check(asked = false) {
    return (running ??= run(asked)
      .catch(() => show({ phase: "failed" }))
      .finally(() => (running = null)))
  }

  return {
    check,
    get update() {
      return update
    },
    watch(listener: (update: Update) => void) {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    },
    async install() {
      const { release } = recall()
      if (release && shelf.has(release.sha256)) await shelf.install(release.sha256)
      else await check()
    },
  }
}
