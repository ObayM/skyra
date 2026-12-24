import { afterEach, expect, test } from "bun:test"
import { createHash } from "node:crypto"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { startServer } from "../../../server/test/devices.ts"
import { openStore } from "../../src/data/store"
import { openSync } from "../../src/data/sync"
import { card, day, expectHonest, fakeClock, hour, memoryFiles, openAccount, review, reviewsOf } from "./account"
import { bunDatabase } from "./bun"

const cleanups: (() => void)[] = []
afterEach(() => cleanups.splice(0).forEach(clean => clean()))

async function account(options?: Parameters<typeof startServer>[0]) {
  const opened = await openAccount("a@b.co", startServer(options))
  cleanups.push(opened.stop)
  return opened
}

const rowsOf = (db: ReturnType<typeof bunDatabase>, kind: string) => db.all<{ id: string; data: string }>("select id, data from records where kind = ? order by id", [kind])

test("two phones and a computer review the same card offline and end up equal", async () => {
  const { clock, desktop, phone } = await account()
  const laptop = desktop()
  const id = laptop.add("What is a limit?")
  const other = laptop.add("What is a slope?")
  await laptop.sync()
  await laptop.sync()
  const one = await phone()
  const two = await phone()
  await one.sync.now()
  await two.sync.now()
  expect(one.store.cards().map(known => known.front).sort()).toEqual(["What is a limit?", "What is a slope?"])

  clock.at += 3 * day
  one.store.grade(id, 1, 1)
  one.store.grade(id, 3, 1, true)
  clock.at += 1000
  laptop.grade(id, 4, 9)
  clock.at += 1000
  two.store.grade(id, 3, 4)
  two.store.grade(other, 2, 3)
  clock.at += 2 * day
  two.store.grade(id, 3, 6)
  one.store.change(id, { front: "Define a limit" })

  await two.sync.now()
  await laptop.sync()
  await one.sync.now()
  await laptop.sync()
  await two.sync.now()

  expect(one.store.answers()).toHaveLength(6)
  expect(one.store.card(id)).toMatchObject({ front: "Define a limit", reps: 2, lapses: 1, due: "2027-01-04" })
  expect(reviewsOf(two.store)).toEqual(reviewsOf(one.store))
  expect(reviewsOf(laptop)).toEqual(reviewsOf(one.store))
  expectHonest(one.store)
})

test("an undo after sync takes the answer back everywhere, even from a phone whose clock is behind", async () => {
  const { clock, desktop, phone } = await account()
  const laptop = desktop()
  const id = laptop.add("What is a limit?")
  await laptop.sync()
  const slow = await phone({ clock: fakeClock(clock.at - hour) })
  const other = await phone()
  await slow.sync.now()
  await other.sync.now()
  const before = other.store.card(id)
  const answer = other.store.grade(id, 1, 1)
  await other.sync.now()
  await slow.sync.now()
  await laptop.sync()
  expect(slow.store.card(id)?.lapses).toBe(1)
  slow.store.ungrade(answer)
  await slow.sync.now()
  await other.sync.now()
  await laptop.sync()
  for (const side of [slow.store, other.store, laptop]) {
    expect(side.answers()).toEqual([])
    expect(side.cards()).toEqual([before])
  }
})

test("an answer undone before it was ever sent never shows up elsewhere", async () => {
  const { post, clock, phone } = await account()
  await post({ since: 0, changes: [card("k1", clock.at)] })
  const { store, sync } = await phone()
  await sync.now()
  store.ungrade(store.grade("k1", 1, 1))
  await sync.now()
  const other = await phone()
  await other.sync.now()
  expect(other.store.answers()).toEqual([])
  expect(other.store.card("k1")).toEqual(store.card("k1"))
})

test("edits and deletes: the later one wins, whichever it is", async () => {
  const { clock, desktop, phone } = await account()
  const laptop = desktop()
  const [edited, deleted] = [laptop.add("One"), laptop.add("Two")]
  await laptop.sync()
  const { store, sync } = await phone()
  await sync.now()
  clock.at += 1000
  store.remove(edited)
  store.change(deleted, { front: "Two, edited" })
  clock.at += 1000
  laptop.change(edited, { front: "One, edited later" })
  laptop.remove(deleted)
  await sync.now()
  await laptop.sync()
  await sync.now()
  expect(store.cards().map(known => known.front)).toEqual(["One, edited later"])
  expect(reviewsOf(laptop)).toEqual(reviewsOf(store))
})

test("a deleted card comes back with its answers when it is restored", async () => {
  const { post, clock, phone } = await account()
  await post({ since: 0, changes: [card("k1", clock.at), review("r1", "k1", clock.at)] })
  const { store, sync } = await phone()
  const other = await phone()
  await sync.now()
  const before = store.card("k1")
  const removed = store.remove("k1")!
  await sync.now()
  await other.sync.now()
  expect(other.store.cards()).toEqual([])
  store.restore(removed)
  await sync.now()
  await other.sync.now()
  expect(store.card("k1")).toEqual(before)
  expect(other.store.card("k1")).toEqual(before)
})

test("a phone an hour behind still wins with an edit made after it saw the newer card", async () => {
  const { post, clock, phone } = await account()
  await post({ since: 0, changes: [card("k1", clock.at)] })
  const { store, sync } = await phone({ clock: fakeClock(clock.at - hour) })
  const ahead = await phone({ clock: fakeClock(clock.at + hour) })
  await sync.now()
  await ahead.sync.now()
  ahead.store.change("k1", { front: "From the future" })
  await ahead.sync.now()
  await sync.now()
  store.change("k1", { front: "Edited here" })
  await sync.now()
  await ahead.sync.now()
  expect(store.card("k1")?.front).toBe("Edited here")
  expect(ahead.store.card("k1")?.front).toBe("Edited here")
})

test("thousands of records come and go in pages, and nothing is pushed before the first pull ends", async () => {
  const { post, clock, phone } = await account()
  const cards = Array.from({ length: 700 }, (_, n) => card(`k${n}`, clock.at))
  const reviews = Array.from({ length: 700 }, (_, n) => review(`r${n}`, `k${n}`, clock.at + n))
  await post({ since: 0, changes: [...cards, ...reviews] })
  const bodies: { since: number; changes: unknown[] }[] = []
  const watching = (async (url: string, init: RequestInit) => {
    bodies.push(JSON.parse(init.body as string))
    return fetch(url, init)
  }) as typeof fetch
  const { store, sync } = await phone({ fetch: watching })
  for (let n = 0; n < 1100; n++) store.add({ front: `Mine ${n}`, back: "Back" })
  const filled: boolean[] = [store.remote.filled()]
  store.watch("card", () => filled.push(store.remote.filled()))
  await sync.now()
  expect(filled).toEqual([false, false, false, true])
  expect(bodies.map(body => body.changes.length)).toEqual([0, 0, 0, 500, 500, 100])
  expect(bodies.map(body => body.since).slice(0, 3)).toEqual([0, 500, 1000])
  expect(store.cards()).toHaveLength(1800)
  expect(store.answers()).toHaveLength(700)
  const other = await phone()
  await other.sync.now()
  expect(reviewsOf(other.store)).toEqual(reviewsOf(store))
})

test("a revoked token signs the phone out and keeps its data, and pairing again sends what waited", async () => {
  const { post, call, clock, token, device, phone } = await account()
  await post({ since: 0, changes: [card("k1", clock.at)] })
  const { db, store, sync, token: old } = await phone()
  await sync.now()
  await call("POST", "/v1/signout", {}, old)
  store.grade("k1", 3, 4)
  const seen: string[] = []
  sync.onState(state => seen.push(state.phase))
  await sync.now()
  expect(seen).toEqual(["syncing", "signedOut"])
  expect(clock.waits()).toEqual([])
  store.grade("k1", 3, 5)
  await sync.now()
  expect(seen).toHaveLength(2)
  expect(store.cards()).toHaveLength(1)

  const again = await phone({ db, token: (await device("phone")).token })
  await again.sync.now()
  const { body } = await call("POST", "/v1/sync", { since: 0 }, token)
  expect(body.changes.filter((change: { kind: string }) => change.kind === "review")).toHaveLength(2)
})

test("kinds and shapes this version doesn't know survive, are never sent, and hold nothing up", async () => {
  const { post, clock, token, url, device } = await account()
  await post({ since: 0, changes: [card("k1", clock.at), { kind: "star", id: "s1", at: 5, data: { skill: "Limits" } }] })
  const strange = [
    { kind: "hologram", id: "h1", at: 7, deleted: false, data: { depth: [1, 2] } },
    { kind: "card", id: "k2", at: 7, deleted: false, data: { id: "k2", faces: ["a", "b", "c"] } },
    { kind: "review", id: "r2", at: 7, deleted: false, data: { id: "r2", card: "k1", at: "2026-12-24T09:00:00Z", day: "2026-12-24", grade: 9, days: 1 } },
    { kind: "subject", id: "x", at: 7, deleted: false, data: "text" },
    null, 5, [], { kind: "card" }, { kind: "card", id: "k3", at: "soon" }, { kind: "constructor", id: "__proto__", at: 7, data: {} },
  ]
  const sent: { kind: string; id: string }[] = []
  const odd = (async (address: string, init: RequestInit) => {
    const body = JSON.parse(init.body as string)
    sent.push(...body.changes)
    const answer = await (await fetch(address, init)).json()
    return Response.json({ ...answer, changes: body.since === 0 ? [...strange, ...answer.changes] : answer.changes })
  }) as typeof fetch
  const db = bunDatabase()
  const store = openStore(db, () => clock.at)
  const options = { store, server: url(""), files: memoryFiles(), fetch: odd, clock }
  const first = openSync({ ...options, token, email: "a@b.co" })
  await first.now()
  expect(first.state.phase).toBe("idle")
  expect(store.cards().map(known => known.id)).toEqual(["k1"])
  expect(store.stars()).toHaveLength(1)
  expect(store.answers()).toEqual([])
  expect(store.subjects()).toEqual([])
  expect(rowsOf(db, "hologram")).toEqual([{ id: "h1", data: '{"depth":[1,2]}' }])
  expect(rowsOf(db, "card").map(row => row.id)).toEqual(["k1", "k2"])
  first.close()

  const second = openSync({ ...options, token: (await device("phone")).token, email: "c@d.co" })
  await second.now()
  second.close()
  expect(sent.map(change => change.id).sort()).toEqual(["k1", "s1"])
})

test("another account pulls first, then gets what the phone holds", async () => {
  const started = startServer()
  const mine = await openAccount("a@b.co", started)
  const theirs = await openAccount("c@d.co", started)
  cleanups.push(mine.stop)
  await mine.post({ since: 0, changes: [card("k1", mine.clock.at), review("r1", "k1", mine.clock.at)] })
  await theirs.post({ since: 0, changes: [card("k2", mine.clock.at)] })
  const { db, sync } = await mine.phone()
  await sync.now()
  sync.close()
  const moved = await theirs.phone({ db })
  await moved.sync.now()
  const other = await theirs.phone()
  await other.sync.now()
  expect(other.store.cards().map(known => known.id)).toEqual(["k1", "k2"])
  expect(reviewsOf(other.store)).toEqual(reviewsOf(moved.store))
})

type Break = "before" | "after" | "half" | "page" | "busy"

function flaky(breaks: (Break | null)[]) {
  return (async (url: string, init: RequestInit) => {
    const kind = breaks.shift()
    if (kind === "before") throw new TypeError("Network request failed")
    if (kind === "page") return new Response("<html>Sign in to the airport</html>")
    if (kind === "busy") return new Response("{}", { status: 502 })
    const response = await fetch(url, init)
    if (kind === "after") throw new TypeError("Network request failed")
    return kind === "half" ? new Response((await response.text()).slice(0, 40)) : response
  }) as typeof fetch
}

for (const kind of ["before", "after", "half", "page", "busy"] as Break[]) {
  test(`the network failing half way (${kind}) loses nothing and repeats nothing`, async () => {
    const { post, clock, phone } = await account()
    await post({ since: 0, changes: Array.from({ length: 1200 }, (_, n) => card(`k${n}`, clock.at)) })
    const { store, sync } = await phone({ fetch: flaky([null, kind, null, null, kind, null]) })
    store.grade("k1100", 3, 4)
    await sync.now()
    expect(sync.state.phase).toBe("offline")
    expect(store.cards()).toHaveLength(500)
    await sync.now()
    expect(sync.state.phase).toBe("offline")
    expect(store.cards()).toHaveLength(1200)
    store.grade("k1100", 1, 1)
    await sync.now()
    expect(sync.state).toEqual({ phase: "idle", syncedAt: clock.at })
    const other = await phone()
    await other.sync.now()
    expect(other.store.answers()).toHaveLength(2)
    expect(reviewsOf(other.store)).toEqual(reviewsOf(store))
  })
}

test("offline waits grow, now() doesn't wait, and a success starts them over", async () => {
  const { clock, phone } = await account()
  const breaks: (Break | null)[] = Array(9).fill("before")
  const { store, sync } = await phone({ fetch: flaky(breaks) })
  const settle = async () => {
    await Bun.sleep(0)
    while (sync.state.phase === "syncing") await Bun.sleep(1)
  }
  await sync.now()
  const waits: number[] = []
  for (let n = 0; n < 7; n++) {
    waits.push(clock.waits()[0])
    clock.pass(clock.waits()[0])
    await settle()
  }
  expect(waits).toEqual([5000, 10_000, 20_000, 40_000, 80_000, 160_000, 300_000])
  store.add({ front: "Offline", back: "Card" })
  expect(clock.waits()).toEqual([300_000])
  await sync.now()
  await sync.now()
  expect(sync.state.phase).toBe("idle")
  expect(clock.waits()).toEqual([60_000])
  store.add({ front: "Another", back: "Card" })
  store.add({ front: "And another", back: "Card" })
  expect(clock.waits()).toEqual([3000])
  clock.pass(3000)
  await settle()
  const other = await phone()
  await other.sync.now()
  expect(other.store.cards()).toHaveLength(3)
})

test("one sync runs at a time, and calls during it add up to one more", async () => {
  const { phone } = await account()
  let open = 0
  let most = 0
  let count = 0
  const counting = (async (url: string, init: RequestInit) => {
    count++
    most = Math.max(most, ++open)
    await Bun.sleep(5)
    return fetch(url, init).finally(() => open--)
  }) as typeof fetch
  const { sync } = await phone({ fetch: counting })
  const first = sync.now()
  await Bun.sleep(1)
  await Promise.all([first, sync.now(), sync.now(), sync.now()])
  expect({ most, count }).toEqual({ most: 1, count: 2 })
})

test("an edit made while a sync is on its way is not lost", async () => {
  const { post, clock, phone } = await account()
  await post({ since: 0, changes: [card("k1", clock.at)] })
  let meanwhile = () => {}
  const slow = (async (url: string, init: RequestInit) => {
    const response = await fetch(url, init)
    meanwhile()
    return response
  }) as typeof fetch
  const { store, sync } = await phone({ fetch: slow })
  await sync.now()
  store.change("k1", { front: "First" })
  meanwhile = () => {
    meanwhile = () => {}
    store.change("k1", { front: "Second" })
  }
  await sync.now()
  const other = await phone()
  await other.sync.now()
  expect(other.store.card("k1")?.front).toBe("Second")
})

test("closing while an answer is on its way leaves the data alone", async () => {
  const { post, clock, phone } = await account()
  await post({ since: 0, changes: [card("k1", clock.at)] })
  const { store, sync } = await phone()
  const running = sync.now()
  await Bun.sleep(0)
  sync.close()
  await running
  expect(store.cards()).toEqual([])
  expect(clock.waits()).toEqual([])
})

test("figures download by hash, and a wrong, missing or unrelated file does not", async () => {
  const blobs = mkdtempSync(join(tmpdir(), "skyra-blobs-"))
  cleanups.push(() => rmSync(blobs, { recursive: true }))
  const { post, url, token, phone } = await account({ blobs })
  const upload = async (text: string) => {
    const sha = createHash("sha256").update(text).digest("hex")
    await fetch(url(`/v1/blobs/${sha}`), { method: "PUT", headers: { authorization: `Bearer ${token}` }, body: text })
    return sha
  }
  const file = (subject: string, path: string, sha: string) => ({ kind: "file", id: `${subject}/${path}`, at: 5, data: { subject, path, sha, size: 4 } })
  const [good, wrong, book, sneaky, inside, lesson] = await Promise.all(["good", "wrong", "book", "sneaky", "inside", "lesson"].map(upload))
  const seen = card("k1", 5)
  Object.assign(seen.data, { frontPicture: "a.png", backPicture: "b.png", backScene: { objects: [{ type: "image", src: "/inside.png" }] } })
  const other = card("k2", 5)
  Object.assign(other.data, { frontPicture: "c.png", backPicture: "../../d.png" })
  await post({ since: 0, changes: [seen, other, file("figures", "lesson.png", lesson), file("figures", "inside.png", inside), file("figures", "a.png", good), file("figures", "b.png", wrong), file("figures", "c.png", "0".repeat(64)), file("s1", "book.png", book), file("figures", "../../d.png", sneaky), file("figures", "notes.pdf", book)] })
  const asked: string[] = []
  const twisted = (async (address: string, init: RequestInit) => {
    if (!address.endsWith("/v1/sync")) asked.push(address.slice(-64))
    return address.endsWith(wrong) ? new Response("other") : fetch(address, init)
  }) as typeof fetch
  const files = memoryFiles()
  const { store, sync } = await phone({ fetch: twisted, files })
  const arrived: string[] = []
  const all = new Promise<void>(done => store.watch("picture", ids => void (arrived.push(...ids), files.saved.size === 4 && done())))
  await sync.now()
  await all
  expect([...files.saved.keys()].sort()).toEqual([`${good}.png`, `${sneaky}.png`, `${inside}.png`, `${lesson}.png`].sort())
  expect(store.pictureUrl("a.png")).toBe(`file:///pictures/${good}.png`)
  for (const name of ["b.png", "c.png", "book.png", "", undefined]) expect(store.pictureUrl(name)).toBeUndefined()
  await sync.now()
  await Bun.sleep(5)
  expect(asked.sort()).toEqual([good, wrong, "0".repeat(64), sneaky, inside, lesson].sort())
  await post({ since: 0, changes: [{ kind: "file", id: "figures/a.png", at: 9, deleted: true }] })
  await sync.now()
  expect(store.pictureUrl("a.png")).toBeUndefined()
})

test("a photo is uploaded before its record, once, and reaches another phone", async () => {
  const blobs = mkdtempSync(join(tmpdir(), "skyra-blobs-"))
  cleanups.push(() => rmSync(blobs, { recursive: true }))
  const { url, token, post, phone } = await account({ blobs })
  const files = memoryFiles()
  let full = true
  const sent: string[] = []
  const guarded = (async (address: string, init: RequestInit) => {
    if (init.method === "PUT") sent.push(address.slice(-64))
    return init.method === "PUT" && full ? new Response("", { status: 503 }) : fetch(address, init)
  }) as typeof fetch
  const one = await phone({ files, fetch: guarded })
  await one.sync.now()
  const bytes = Buffer.from("a photo")
  const sha = await files.sha256(bytes)
  const photo = { sha, size: bytes.length, url: await files.save(`${sha}.jpg`, bytes) }
  expect(one.store.keepPhoto(photo)).toBe(`${sha}.jpg`)
  expect(one.store.pictureUrl(`${sha}.jpg`)).toBe(photo.url)
  one.store.set("theme", "light")
  await one.sync.now()
  await Bun.sleep(20)
  const kinds = async () => (await post({ since: 0, changes: [] })).changes.map((change: { kind: string }) => change.kind)
  expect(await kinds()).toEqual(["setting"])
  expect(one.sync.state.phase).toBe("offline")

  full = false
  await one.sync.now()
  await Bun.sleep(20)
  expect((await fetch(url(`/v1/blobs/${sha}`), { headers: { authorization: `Bearer ${token}` } })).status).toBe(200)
  await one.sync.now()
  expect(await kinds()).toEqual(["setting", "file"])
  one.store.keepPhoto(photo)
  await one.sync.now()
  await Bun.sleep(20)
  expect(sent).toEqual([sha, sha])

  const two = await phone()
  await two.sync.now()
  await Bun.sleep(20)
  expect(two.store.pictureUrl(`${sha}.jpg`)).toBe(photo.url)
})
