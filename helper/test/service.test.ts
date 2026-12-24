import { afterAll, expect, test } from "bun:test"
import { chmodSync, existsSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { canServe, Service, unitOf } from "../src/service.ts"
import { removeTempDirs, tempDir } from "./fakes/kit.ts"

afterAll(removeTempDirs)

function setup(code = 0) {
  const dir = tempDir("service-")
  const systemctl = join(dir, "systemctl")
  const log = join(dir, "calls")
  writeFileSync(systemctl, `#!/bin/sh\necho "$@" >> "${log}"\nexit ${code}\n`)
  chmodSync(systemctl, 0o755)
  const folder = join(dir, "systemd/user")
  const calls = () => (existsSync(log) ? readFileSync(log, "utf8").trim().split("\n") : [])
  const service = (unit = "one") => new Service({ folder, systemctl, unit })
  return { service, calls, file: join(folder, "skyra-host.service") }
}

const starting = ["--user daemon-reload", "--user enable skyra-host.service", "--user restart skyra-host.service"]
const ending = ["--user disable --now skyra-host.service", "--user daemon-reload"]

test("the service comes with the first phone and goes with the last", async () => {
  const { service, calls, file } = setup()
  const kept = service()
  await kept.keep(false)
  expect(calls()).toEqual([])
  await Promise.all([kept.keep(true), kept.keep(true)])
  expect(readFileSync(file, "utf8")).toBe("one")
  expect(calls()).toEqual(starting)
  await service("two").keep(true)
  expect(calls()).toEqual([...starting, ...starting])
  await kept.keep(false)
  expect(existsSync(file)).toBe(false)
  expect(calls()).toEqual([...starting, ...starting, ...ending])
})

test("a service that didn't start is tried again next time", async () => {
  const { service, file } = setup(1)
  await expect(service().keep(true)).rejects.toThrow("systemctl daemon-reload gave 1")
  expect(existsSync(file)).toBe(false)
})

test("the unit quotes what systemd would read", () => {
  const unit = unitOf("/a b/bun", "/x$y/100%/host.ts", { SKYRA_DATA: '/d "q"', LIMN: undefined, SKYRA_SERVER: "http://x\nExecStart=/bin/sh" })
  expect(unit).toContain('ExecStart="/a b/bun" --smol "/x$$y/100%%/host.ts"\n')
  expect(unit).toContain('Environment="SKYRA_DATA=/d \\"q\\""\n')
  expect(unit).not.toContain("LIMN")
  expect(unit.match(/ExecStart/g)).toHaveLength(1)
})

test("only the real data folder on linux gets a service", () => {
  const home = { HOME: "/home/a" }
  expect(canServe({ ...home, SKYRA_DATA: "/home/a/.local/share/skyra" }, "linux")).toBe(true)
  expect(canServe({ ...home, SKYRA_DATA: "/tmp/scratch" }, "linux")).toBe(false)
  expect(canServe({ ...home, APPIMAGE: "/a/Skyra.AppImage" }, "linux")).toBe(false)
  expect(canServe(home, "darwin")).toBe(false)
})
