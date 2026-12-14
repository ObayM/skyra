import { afterEach, expect, test } from "bun:test"
import { createHash } from "node:crypto"
import { mkdtempSync, readdirSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { serve } from "../main.ts"

const cleanup: (() => void)[] = []
afterEach(() => cleanup.splice(0).forEach(step => step()))

function start() {
  const blobs = mkdtempSync(join(tmpdir(), "skyra-blobs-"))
  const { server } = serve({ db: ":memory:", secret: "test", port: 0, mail: async () => {}, newCode: () => "123456", blobs })
  cleanup.push(() => server.stop(), () => rmSync(blobs, { recursive: true, force: true }))
  const url = (path: string) => `http://localhost:${server.port}${path}`
  const computer = async (email: string) => {
    const send = (method: string, path: string, body?: object, token?: string) =>
      fetch(url(path), { method, headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) })
    await send("POST", "/v1/code", { email })
    const { token } = await (await send("POST", "/v1/verify", { email, code: "123456" })).json()
    const call = async (method: string, path: string, body?: object) => {
      const response = await send(method, path, body, token)
      return { status: response.status, body: await response.json() }
    }
    const put = (bytes: Uint8Array) => fetch(url(`/v1/blobs/${shaOf(bytes)}`), { method: "PUT", headers: { authorization: `Bearer ${token}` }, body: bytes })
    return { call, put }
  }
  const visit = async (path: string) => {
    const response = await fetch(url(path))
    return { status: response.status, html: await response.text() }
  }
  const stored = () => readdirSync(blobs, { recursive: true }).filter(name => String(name).length > 60).length
  return { computer, visit, stored }
}

const shaOf = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex")

const learning = [
  { kind: "subject", id: "s1", at: 1, deleted: false, data: { id: "s1", name: "Secret subject", created: "2026-12-01T00:00:00Z" } },
  { kind: "chat", id: "c1", at: 1, deleted: false, data: { title: "Secret title", subject: "s1", created: "2026-12-01T00:00:00Z", updated: "2026-12-02T00:00:00Z" } },
  { kind: "star", id: "a", at: 1, deleted: false, data: { skill: "Ohm's law", chat: "c1", at: "2026-12-01T01:00:00Z" } },
  { kind: "star", id: "b", at: 1, deleted: false, data: { skill: "Kirchhoff's rules", chat: "c1", at: "2026-12-01T02:00:00Z" } },
]

test("a learner picks a name, and their sky is public only while they want it", async () => {
  const { computer, visit } = start()
  const learner = await computer("learner@example.com")
  await learner.call("POST", "/v1/sync", { since: 0, changes: learning })
  expect(await learner.call("POST", "/v1/profile", { name: " Nour-1 ", public: false })).toEqual({ status: 200, body: { name: "nour-1", public: false } })
  expect((await visit("/@nour-1")).status).toBe(404)
  await learner.call("POST", "/v1/profile", { name: "nour-1", public: true })
  const shown = await visit("/@Nour-1")
  expect(shown.status).toBe(200)
  expect(shown.html).toContain("@nour-1")
  expect(shown.html).toContain("2 stars")
  expect(shown.html).toContain("<svg")
  for (const secret of ["Secret", "Ohm", "Kirchhoff", "c1", "s1"]) expect(shown.html).not.toContain(secret)
  expect((await learner.call("GET", "/v1/me")).body.profile).toEqual({ name: "nour-1", public: true })
})

test("a name is taken once, and a bad or reserved name is refused", async () => {
  const { computer } = start()
  const first = await computer("first@example.com")
  const second = await computer("second@example.com")
  await first.call("POST", "/v1/profile", { name: "sky", public: true })
  expect(await second.call("POST", "/v1/profile", { name: "SKY", public: true })).toEqual({ status: 409, body: { error: "taken" } })
  for (const name of ["ab", "-dash", "has space", "admin", "x".repeat(31), "<b>"]) expect((await second.call("POST", "/v1/profile", { name, public: true })).status).toBe(400)
  expect((await first.call("POST", "/v1/profile", { name: "sky2", public: true })).status).toBe(200)
  expect((await second.call("POST", "/v1/profile", { name: "sky", public: true })).status).toBe(200)
})

test("deleting an account removes its records, its name and the books only it had", async () => {
  const { computer, visit, stored } = start()
  const learner = await computer("learner@example.com")
  const friend = await computer("friend@example.com")
  const shared = new TextEncoder().encode("a shared textbook")
  const own = new TextEncoder().encode("my own notes")
  await learner.put(shared)
  await learner.put(own)
  await friend.put(shared)
  await learner.call("POST", "/v1/sync", { since: 0, changes: learning })
  await learner.call("POST", "/v1/profile", { name: "nour", public: true })
  expect(stored()).toBe(2)
  expect(await learner.call("DELETE", "/v1/me")).toEqual({ status: 200, body: {} })
  expect(stored()).toBe(1)
  expect((await learner.call("GET", "/v1/me")).status).toBe(401)
  expect((await visit("/@nour")).status).toBe(404)
  const again = await computer("learner@example.com")
  expect((await again.call("POST", "/v1/sync", { since: 0, changes: [] })).body.changes).toEqual([])
  expect((await again.call("GET", "/v1/me")).body.profile).toBeNull()
})
