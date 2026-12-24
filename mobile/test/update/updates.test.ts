import { expect, test } from "bun:test"
import { openUpdates, type Update } from "../../src/update/updates"
import { wordsIn } from "../../src/update/words"

const hour = 60 * 60_000
const sha = (letter: string) => letter.repeat(64)
const release = (build: number, sha256 = sha("a")) => ({ version: `0.${build}.0`, build, sha256, size: 10 })

function phone(published: unknown = release(7)) {
  const world = {
    published,
    status: 200,
    offline: false,
    wifi: true,
    time: 1_000 * hour,
    memory: null as string | null,
    kept: new Set<string>(),
    arrives: async (sha256: string) => sha256,
    asked: [] as (string | null)[],
    downloads: [] as string[],
    installed: [] as string[],
    seen: [] as Update[],
  }
  const open = (build = 5) => {
    const updates = openUpdates({
      build,
      server: "https://skyra.test",
      token: "secret",
      fetch: (async (_: string, init: RequestInit) => {
        world.asked.push(new Headers(init.headers).get("authorization"))
        if (world.offline) throw new TypeError("offline")
        return Response.json(world.published, { status: world.status })
      }) as unknown as typeof fetch,
      onFreeWifi: () => world.wifi,
      memory: { read: () => world.memory, write: text => void (world.memory = text) },
      now: () => world.time,
      shelf: {
        has: sha256 => world.kept.has(sha256),
        async download(sha256, url, headers) {
          world.downloads.push(`${url} ${headers.authorization}`)
          if ((await world.arrives(sha256)) !== sha256) return false
          world.kept.add(sha256)
          return true
        },
        install: async sha256 => void world.installed.push(sha256),
        clear: except => world.kept.forEach(kept => kept !== except && world.kept.delete(kept)),
      },
    })
    updates.watch(update => world.seen.push(update))
    return updates
  }
  return { world, open }
}

test("a newer build downloads on Wi-Fi and waits for Install", async () => {
  const { world, open } = phone()
  const updates = open()
  await updates.check()
  expect(world.seen).toEqual([{ phase: "checking" }, { phase: "downloading", version: "0.7.0" }, { phase: "ready", version: "0.7.0" }])
  expect(world.asked).toEqual(["Bearer secret"])
  expect(world.downloads).toEqual(["https://skyra.test/v1/app/android/apk Bearer secret"])
  expect(world.installed).toEqual([])
  await updates.install()
  expect(world.installed).toEqual([sha("a")])
})

test("the same build, an older one or none at all is up to date, and old files go", async () => {
  for (const [published, status] of [[release(5), 200], [release(4), 200], [{ error: "not_found" }, 404]] as const) {
    const { world, open } = phone(published)
    world.status = status
    world.kept.add(sha("b"))
    const updates = open()
    await updates.check()
    expect(updates.update).toEqual({ phase: "current" })
    expect([world.downloads.length, world.kept.size]).toEqual([0, 0])
  }
})

test("it asks again only after four hours, or when told to", async () => {
  const { world, open } = phone(release(5))
  await open().check()
  world.time += 3 * hour
  await open().check()
  expect(world.asked.length).toBe(1)
  await open().check(true)
  expect(world.asked.length).toBe(2)
  world.time += 4 * hour
  await open().check()
  expect(world.asked.length).toBe(3)
  world.time -= 48 * hour
  await open().check()
  expect(world.asked.length).toBe(4)
})

test("on mobile data it waits, then downloads on the next open with Wi-Fi without asking again", async () => {
  const { world, open } = phone()
  world.wifi = false
  const updates = open()
  await updates.check()
  expect([updates.update, world.downloads.length]).toEqual([{ phase: "waiting", version: "0.7.0" }, 0])
  world.wifi = true
  await updates.check()
  expect([updates.update, world.asked.length]).toEqual([{ phase: "ready", version: "0.7.0" }, 1])
})

test("a broken download is tried again on the next open", async () => {
  const { world, open } = phone()
  world.arrives = () => Promise.reject(new Error("cut off"))
  const updates = open()
  await updates.check()
  expect([updates.update, world.kept.size]).toEqual([{ phase: "failed" }, 0])
  world.arrives = async sha256 => sha256
  await updates.check()
  expect(updates.update).toEqual({ phase: "ready", version: "0.7.0" })
})

test("a file with the wrong hash is never offered, and not downloaded again until it changes or is asked for", async () => {
  const { world, open } = phone()
  world.arrives = async () => sha("f")
  await open().check()
  world.time += 5 * hour
  const updates = open()
  await updates.check()
  expect([updates.update, world.downloads.length, world.asked.length]).toEqual([{ phase: "failed" }, 1, 2])
  world.arrives = async sha256 => sha256
  await updates.check(true)
  expect(updates.update).toEqual({ phase: "ready", version: "0.7.0" })

  world.published = release(8, sha("b"))
  world.time += 5 * hour
  await updates.check()
  expect([updates.update, [...world.kept]]).toEqual([{ phase: "ready", version: "0.8.0" }, [sha("b")]])
})

test("a ready update stays ready offline, and with nothing known it says it could not check", async () => {
  const { world, open } = phone()
  world.offline = true
  const updates = open()
  await updates.check()
  expect(updates.update).toEqual({ phase: "failed" })
  world.offline = false
  await updates.check()
  world.offline = true
  world.time += 5 * hour
  await updates.check()
  expect(updates.update).toEqual({ phase: "ready", version: "0.7.0" })
})

test("a strange answer or a refused token downloads nothing", async () => {
  for (const [published, status] of [[release(7, "../../x"), 200], [{ version: "1.0.0" }, 200], [null, 200], [{ error: "signed_out" }, 401]] as const) {
    const { world, open } = phone(published)
    world.status = status
    const updates = open()
    await updates.check()
    expect([updates.update, world.downloads.length]).toEqual([{ phase: "failed" }, 0])
  }
})

test("two checks at once are one", async () => {
  const { world, open } = phone()
  const updates = open()
  await Promise.all([updates.check(), updates.check(true)])
  expect([world.asked.length, world.downloads.length]).toEqual([1, 1])
})

test("Install with the file gone looks for it again", async () => {
  const { world, open } = phone()
  const updates = open()
  await updates.check()
  world.kept.clear()
  await updates.install()
  expect([world.installed.length, world.downloads.length, updates.update.phase]).toEqual([0, 2, "ready"])
})

test("the line names the version", () => {
  expect(wordsIn("en").line({ phase: "ready", version: "0.7.0" })).toBe("Version 0.7.0 is ready")
  expect(wordsIn("ar").line({ phase: "current" })).toBe("لديك أحدث إصدار")
})
