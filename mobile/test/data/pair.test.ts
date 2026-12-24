import { afterEach, expect, test } from "bun:test"
import { createHmac, generateKeyPairSync, randomBytes } from "node:crypto"
import { startServer } from "../../../server/test/devices.ts"
import { pair, readLink } from "../../src/data/pair"
import type { Crypto, Link } from "../../src/data/pair"

const running: { stop: (now: boolean) => void }[] = []
afterEach(() => running.splice(0).forEach(server => server.stop(true)))

const crypto: Crypto = {
  keyPair() {
    const { x, d } = generateKeyPairSync("x25519").privateKey.export({ format: "jwk" })
    return { publicKey: new Uint8Array(Buffer.from(x!, "base64url")), secretKey: new Uint8Array(Buffer.from(d!, "base64url")) }
  },
  hmacSha256: async (key, message) => new Uint8Array(createHmac("sha256", key).update(message).digest()),
}

async function scanned() {
  const started = startServer()
  running.push(started.server)
  const { call, signIn, url } = started
  const laptop = await signIn("a@b.co")
  const start = async (token = laptop.token) => (await call("POST", "/v1/pair", undefined, token)).body as { id: string; code: string; device: string }
  const { id, code, device } = await start()
  const secret = randomBytes(32)
  const hostKey = randomBytes(32)
  const text = `skyra://pair?code=${code}&host=${device}&key=${hostKey.toString("base64url")}&secret=${secret.toString("base64url")}&name=${encodeURIComponent("Obay's laptop & مكتب")}`
  return { ...started, laptop, start, id, secret, hostKey, text, options: { name: "Pixel", server: url(""), crypto, fetch } }
}

test("a scanned link signs the phone in with a proof the computer can check", async () => {
  const { call, laptop, id, secret, hostKey, text, options } = await scanned()
  const link = readLink(` ${text}\n`) as Link
  expect(link.name).toBe("Obay's laptop & مكتب")
  const paired = await pair({ link, ...options })
  if ("refused" in paired) throw new Error(paired.refused)
  expect(paired).toMatchObject({ email: "a@b.co", host: laptop.id, hostKey: new Uint8Array(hostKey) })
  expect(paired.secretKey).toHaveLength(32)
  const state = (await call("GET", `/v1/pair/${id}`, undefined, laptop.token)).body
  expect(state).toMatchObject({ state: "claimed", name: "Pixel", device: paired.device, key: Buffer.from(paired.publicKey).toString("base64url") })
  expect(state.proof).toBe(createHmac("sha256", secret).update(paired.publicKey).digest("base64url"))
  expect((await call("GET", "/v1/me", undefined, paired.token)).body.computers).toHaveLength(2)
  expect(await pair({ link, ...options })).toEqual({ refused: "expired" })
})

test("pairing again with the phone's token keeps it one device", async () => {
  const { start, text, options } = await scanned()
  const link = readLink(text) as Link
  const first = await pair({ link, ...options })
  if ("refused" in first) throw new Error(first.refused)
  const again = await pair({ link: { ...link, code: (await start()).code }, ...options, token: first.token })
  expect(again).toMatchObject({ token: first.token, device: first.device })
})

test("a link that isn't whole is refused with a reason", async () => {
  const { text } = await scanned()
  const refused = (link: string) => (readLink(link) as { refused?: string }).refused
  expect(refused("https://skyra.obayy.dev")).toBe("notSkyra")
  expect(refused("")).toBe("notSkyra")
  expect(refused("skyra://pair?")).toBe("incomplete")
  for (const part of ["code", "host", "key", "secret"]) {
    expect(refused(text.replace(new RegExp(`${part}=[^&]*&`), ""))).toBe("incomplete")
    expect(refused(text.replace(`${part}=`, `${part}=!`))).toBe("malformed")
  }
  expect(refused(text.replace("name=", "name=%E0%A4%A"))).toBe("malformed")
  expect(refused(text.replace(/&name=.*/, ""))).toBeUndefined()
})

test("claiming says why it failed", async () => {
  const { text, options } = await scanned()
  const link = readLink(text) as Link
  const failing = (answer: () => Promise<Response>) => pair({ link, ...options, fetch: answer as unknown as typeof fetch })
  expect(await failing(async () => { throw new TypeError("Network request failed") })).toEqual({ refused: "offline" })
  expect(await failing(async () => new Response("<html>"))).toEqual({ refused: "server" })
  expect(await failing(async () => Response.json({ token: 5 }))).toEqual({ refused: "server" })
  expect(await failing(async () => Response.json({ error: "too_many" }, { status: 429 }))).toEqual({ refused: "tooMany" })
  expect(await failing(async () => Response.json({}, { status: 500 }))).toEqual({ refused: "server" })
})
