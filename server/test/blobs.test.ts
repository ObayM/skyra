import { afterEach, expect, test } from "bun:test"
import { createHash } from "node:crypto"
import { mkdtempSync, readdirSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { serve } from "../main.ts"

const cleanup: (() => void)[] = []
afterEach(() => cleanup.splice(0).forEach(step => step()))

function start(quota?: number) {
  const blobs = mkdtempSync(join(tmpdir(), "skyra-blobs-"))
  const { server } = serve({ db: ":memory:", secret: "test", port: 0, mail: async () => {}, newCode: () => "123456", blobs, quota })
  cleanup.push(() => server.stop(), () => rmSync(blobs, { recursive: true, force: true }))
  const url = (path: string) => `http://localhost:${server.port}${path}`
  const computer = async (email: string) => {
    const post = (path: string, body: object) => fetch(url(path), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) })
    await post("/v1/code", { email })
    const { token } = await (await post("/v1/verify", { email, code: "123456" })).json()
    const auth = { authorization: `Bearer ${token}` }
    return {
      put: (sha: string, bytes: Uint8Array) => fetch(url(`/v1/blobs/${sha}`), { method: "PUT", headers: auth, body: bytes }),
      get: (sha: string) => fetch(url(`/v1/blobs/${sha}`), { headers: auth }),
      head: (sha: string) => fetch(url(`/v1/blobs/${sha}`), { method: "HEAD", headers: auth }),
    }
  }
  const stored = () => readdirSync(blobs, { recursive: true }).filter(name => String(name).length > 60).length
  return { computer, stored }
}

const book = (text: string) => {
  const bytes = new TextEncoder().encode(text)
  return { bytes, sha: createHash("sha256").update(bytes).digest("hex") }
}

test("a book goes up once and comes back byte for byte", async () => {
  const { computer } = start()
  const laptop = await computer("a@b.co")
  const desktop = await computer("a@b.co")
  const pdf = book("%PDF chapter one")
  expect((await desktop.head(pdf.sha)).status).toBe(404)
  expect((await laptop.put(pdf.sha, pdf.bytes)).status).toBe(200)
  expect((await desktop.head(pdf.sha)).status).toBe(200)
  expect(await (await desktop.get(pdf.sha)).text()).toBe("%PDF chapter one")
})

test("bytes that don't match their hash are refused", async () => {
  const { computer, stored } = start()
  const laptop = await computer("a@b.co")
  const pdf = book("%PDF real")
  expect((await laptop.put(pdf.sha, book("%PDF fake").bytes)).status).toBe(400)
  expect((await laptop.head(pdf.sha)).status).toBe(404)
  expect(stored()).toBe(0)
})

test("another account must upload a book itself, and it is stored once", async () => {
  const { computer, stored } = start()
  const mine = await computer("a@b.co")
  const theirs = await computer("c@d.co")
  const pdf = book("%PDF shared textbook")
  await mine.put(pdf.sha, pdf.bytes)
  expect((await theirs.get(pdf.sha)).status).toBe(404)
  expect((await theirs.put(pdf.sha, pdf.bytes)).status).toBe(200)
  expect(await (await theirs.get(pdf.sha)).text()).toBe("%PDF shared textbook")
  expect(stored()).toBe(1)
})

test("an account can't go past its storage", async () => {
  const { computer } = start(20)
  const laptop = await computer("a@b.co")
  const first = book("0123456789")
  const second = book("abcdefghijklm")
  expect((await laptop.put(first.sha, first.bytes)).status).toBe(200)
  const full = await laptop.put(second.sha, second.bytes)
  expect(full.status).toBe(413)
  expect(await full.json()).toEqual({ error: "full" })
  expect((await laptop.put(first.sha, first.bytes)).status).toBe(200)
})
