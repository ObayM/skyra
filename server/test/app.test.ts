import { afterEach, expect, test } from "bun:test"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { startServer } from "./devices.ts"

const cleanup: (() => void)[] = []
afterEach(() => cleanup.splice(0).forEach(step => step()))

const sha256 = "a".repeat(64)

async function start(app?: string) {
  const { server, url, signIn } = startServer({ app })
  cleanup.push(() => server.stop(true))
  const { token } = await signIn("a@b.co")
  return (path: string, headers: Record<string, string> = {}, auth = `Bearer ${token}`) => fetch(url(path), { headers: { authorization: auth, ...headers } })
}

function appFolder() {
  const app = mkdtempSync(join(tmpdir(), "skyra-app-"))
  cleanup.push(() => rmSync(app, { recursive: true, force: true }))
  return app
}

test("a signed-in device gets the app, whole or from where it stopped", async () => {
  const app = appFolder()
  writeFileSync(join(app, "android.json"), JSON.stringify({ version: "0.2.0", build: 7, sha256, size: 10, note: "private" }))
  const get = await start(app)
  expect((await get("/v1/app/android/apk")).status).toBe(404)
  writeFileSync(join(app, `${sha256}.apk`), "0123456789")
  expect(await (await get("/v1/app/android")).json()).toEqual({ version: "0.2.0", build: 7, sha256, size: 10 })
  const whole = await get("/v1/app/android/apk")
  expect([whole.status, whole.headers.get("content-type"), await whole.text()]).toEqual([200, "application/vnd.android.package-archive", "0123456789"])
  const rest = await get("/v1/app/android/apk", { range: "bytes=4-" })
  expect([rest.status, rest.headers.get("content-range"), await rest.text()]).toEqual([206, "bytes 4-9/10", "456789"])
  expect((await get("/v1/app/android/apk", { range: "bytes=10-" })).status).toBe(416)
  for (const path of ["/v1/app/android", "/v1/app/android/apk"]) expect((await get(path, {}, "Bearer made-up")).status).toBe(401)
})

test("without an app there is nothing to get", async () => {
  for (const app of [undefined, appFolder()]) {
    const get = await start(app)
    for (const path of ["/v1/app/android", "/v1/app/android/apk"]) expect((await get(path)).status).toBe(404)
  }
})
