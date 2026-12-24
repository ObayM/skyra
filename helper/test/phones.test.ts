import { afterAll, expect, test } from "bun:test"
import { createHmac } from "node:crypto"
import { readFileSync, statSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { startServer } from "../../server/test/devices.ts"
import { linkOf, Phones, proven, type News } from "../src/phones.ts"
import { pathOf, qrOf } from "../src/qr.ts"
import { removeTempDirs, tempDir } from "./fakes/kit.ts"

afterAll(removeTempDirs)

async function desk() {
  const server = startServer()
  const { token, id } = await server.signIn("a@b.co")
  const dir = tempDir("phones-")
  writeFileSync(join(dir, "account.json"), JSON.stringify({ token }))
  const links: string[] = []
  const phones = new Phones(dir, server.url("").replace(/\/$/, ""), 5, text => (links.push(text), qrOf(text)))
  const news: News[] = []
  const link = async (at = 0) => {
    while (links.length <= at) await Bun.sleep(2)
    return Object.fromEntries(new URL(links[at]).searchParams)
  }
  const claim = (parts: Record<string, string>, secret = parts.secret) => {
    const key = Buffer.alloc(32, 7)
    const proof = createHmac("sha256", Buffer.from(secret, "base64url")).update(key).digest("base64url")
    return server.call("POST", "/v1/pair/claim", { code: parts.code, name: "Pixel", key: key.toString("base64url"), proof })
  }
  return { ...server, token, id, dir, phones, news, link, claim, tell: (item: News) => void news.push(item) }
}

test("a phone that scans the code is signed in and kept", async () => {
  const { phones, news, link, claim, tell, id, dir } = await desk()
  const pairing = phones.pair(tell)
  const parts = await link()
  expect(parts.host).toBe(id)
  const { device } = (await claim(parts)).body
  await pairing
  expect(news.at(-1)).toEqual({ state: "paired", name: "Pixel" })
  expect((await phones.list()).map(phone => phone.device)).toEqual([device])
  const host = JSON.parse(readFileSync(join(dir, "host.json"), "utf8"))
  expect(host.publicKey).toBe(parts.key)
  expect(Buffer.from(host.secretKey, "base64url").length).toBe(32)
  expect(statSync(join(dir, "host.json")).mode & 0o777).toBe(0o600)
})

test("a phone without the secret is signed out again", async () => {
  const { phones, news, link, claim, tell, call } = await desk()
  const pairing = phones.pair(tell)
  const { token } = (await claim(await link(), Buffer.alloc(32, 1).toString("base64url"))).body
  await pairing
  expect(news.at(-1)).toEqual({ state: "failed", problem: "unsafe" })
  expect(await phones.list()).toEqual([])
  expect((await call("GET", "/v1/me", undefined, token)).status).toBe(401)
})

test("an old code is replaced by a new one", async () => {
  const { phones, link, claim, tell, clock, news } = await desk()
  const pairing = phones.pair(tell)
  const first = await link(0)
  clock.at += 6 * 60_000
  const second = await link(1)
  expect(second.code).not.toBe(first.code)
  expect(second.key).toBe(first.key)
  expect((await claim(first)).status).toBe(400)
  await claim(second)
  await pairing
  expect(news.at(-1)).toEqual({ state: "paired", name: "Pixel" })
})

test("removing a phone signs it out", async () => {
  const { phones, link, claim, tell, call } = await desk()
  const pairing = phones.pair(tell)
  const { token, device } = (await claim(await link())).body
  await pairing
  await phones.remove(device)
  expect(await phones.list()).toEqual([])
  expect((await call("GET", "/v1/me", undefined, token)).status).toBe(401)
})

test("a phone that signed itself out leaves the list", async () => {
  const { phones, link, claim, tell, call } = await desk()
  const pairing = phones.pair(tell)
  const { token } = (await claim(await link())).body
  await pairing
  await call("POST", "/v1/signout", {}, token)
  expect(await phones.list()).toEqual([])
})

test("stopping says nothing more", async () => {
  const { phones, news, link, claim, tell } = await desk()
  const pairing = phones.pair(tell)
  const parts = await link()
  phones.stop()
  await pairing
  await claim(parts)
  expect(news.filter(item => !("path" in item))).toEqual([])
})

test("without an account or a connection it says why", async () => {
  const news: News[] = []
  const dir = tempDir("phones-")
  await new Phones(dir, "http://127.0.0.1:9").pair(item => void news.push(item))
  writeFileSync(join(dir, "account.json"), JSON.stringify({ token: "x" }))
  await new Phones(dir, "http://127.0.0.1:9").pair(item => void news.push(item))
  expect(news).toEqual([{ state: "failed", problem: "signed_out" }, { state: "failed", problem: "offline" }])
})

test("a proof only fits its own secret and key", () => {
  const secret = Buffer.alloc(32, 1).toString("base64url")
  const key = Buffer.alloc(32, 2).toString("base64url")
  const proof = createHmac("sha256", Buffer.alloc(32, 1)).update(Buffer.alloc(32, 2)).digest("base64url")
  expect(proven(secret, key, proof)).toBe(true)
  expect(proven(key, key, proof)).toBe(false)
  expect(proven(secret, key, "")).toBe(false)
})

test("a code is drawn the way other encoders draw it", () => {
  const link = linkOf({ code: "a".repeat(22), host: "0123456789abcdef", key: "K".repeat(43), secret: "s".repeat(43), name: "حاسوب" })
  const code = qrOf(link)
  expect(code.length).toBe(53)
  expect(pathOf(code)).toStartWith("M0,0h1v1h-1z")
  expect(new Bun.CryptoHasher("sha1").update(qrOf("x".repeat(60)).flat().map(Number).join("")).digest("hex")).toBe("10b3be1edca1c93ac578713294514e835ef82983")
})
