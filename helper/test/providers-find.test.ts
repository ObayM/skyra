import { afterAll, expect, test } from "bun:test"
import { chmodSync, mkdirSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { findAgy, findCodex, findDesktopClaude, providerHome, searchPath } from "../src/providers/find.ts"
import { removeTempDirs, tempDir } from "./fakes/kit.ts"

function fake(dir: string, name: string, version: string, serverWorks = true) {
  mkdirSync(dir, { recursive: true })
  const path = join(dir, name)
  const server = name === "codex" ? "app-server" : "acp"
  writeFileSync(path, `#!/bin/sh\nif [ "$1" = "--version" ]; then echo "${version}"; exit 0; fi\nif [ "$1" = "${server}" ]; then exit ${serverWorks ? 0 : 1}; fi\nexit 1\n`)
  chmodSync(path, 0o755)
  return path
}

const emptyHome = tempDir("skyra-find-home-")
afterAll(removeTempDirs)

test("codex: the setting first, then PATH, then ~/.local/bin", async () => {
  const root = tempDir("skyra-find-")
  const set = fake(join(root, "set"), "codex", "codex-cli 0.176.0-alpha.10")
  const onPath = fake(join(root, "path"), "codex", "codex-cli 0.180.0")
  expect(await findCodex({ setting: set, home: emptyHome, path: join(root, "path") })).toEqual({ path: set, version: "0.176.0-alpha.10" })
  expect(await findCodex({ home: emptyHome, path: join(root, "path") })).toEqual({ path: onPath, version: "0.180.0" })
  expect(await findCodex({ setting: join(root, "nope"), home: emptyHome, path: join(root, "path") })).toEqual({ path: onPath, version: "0.180.0" })
  const home = tempDir("skyra-find-home-")
  const local = fake(join(home, ".local/bin"), "codex", "codex-cli 0.174.0")
  expect(await findCodex({ home, path: "" })).toEqual({ path: local, version: "0.174.0" })
})

test("codex: too old, odd output or a broken app-server are skipped", async () => {
  const root = tempDir("skyra-find-")
  expect(await findCodex({ setting: fake(join(root, "a"), "codex", "codex-cli 0.150.2"), home: emptyHome, path: "" })).toBeNull()
  expect(await findCodex({ setting: fake(join(root, "b"), "codex", "hello"), home: emptyHome, path: "" })).toBeNull()
  expect(await findCodex({ setting: fake(join(root, "c"), "codex", "codex-cli 0.176.0", false), home: emptyHome, path: "" })).toBeNull()
})

test("codex: the newest VS Code extension copy as a last resort", async () => {
  const home = tempDir("skyra-find-home-")
  const ext = (v: string) => join(home, `.vscode/extensions/openai.chatgpt-${v}-linux-x64/bin/linux-x86_64`)
  fake(ext("26.1201.1"), "codex", "codex-cli 0.174.0-alpha.17")
  const newest = fake(ext("26.1204.1"), "codex", "codex-cli 0.176.0-alpha.10")
  fake(ext("26.1101.1"), "codex", "codex-cli 0.100.0")
  expect(await findCodex({ home, path: "" })).toEqual({ path: newest, version: "0.176.0-alpha.10" })
})

test("agy", async () => {
  const root = tempDir("skyra-find-")
  const good = fake(join(root, "good"), "agy", "1.5.27")
  expect(await findAgy({ home: emptyHome, path: join(root, "good") })).toEqual({ path: good, version: "1.5.27" })
  expect(await findAgy({ setting: fake(join(root, "old"), "agy", "1.4.9"), home: emptyHome, path: "" })).toBeNull()
  expect(await findAgy({ setting: fake(join(root, "noacp"), "agy", "1.5.27", false), home: emptyHome, path: "" })).toBeNull()
  expect(await findAgy({ home: emptyHome, path: "" })).toBeNull()
})

test("claude: the newest copy the Claude desktop app keeps", () => {
  const local = tempDir("skyra-find-local-")
  const store = join(local, "Claude-Data", "claude_pzs8sxrjxfjjc", "claude-code")
  for (const version of ["2.1.99", "2.1.335", "2.1.40"]) {
    mkdirSync(join(store, version, "b4d854cb6e07"), { recursive: true })
    writeFileSync(join(store, version, "b4d854cb6e07", "claude.exe"), "")
  }
  expect(findDesktopClaude(local)).toBe(join(store, "2.1.335", "b4d854cb6e07", "claude.exe"))
  expect(findDesktopClaude(emptyHome)).toBeNull()
})

test("agy: where its Windows installer puts it", async () => {
  const local = tempDir("skyra-find-local-")
  const placed = fake(join(local, "agy", "bin"), "agy.exe", "1.9.0")
  expect(await findAgy({ home: emptyHome, path: "", localAppData: local })).toEqual({ path: placed, version: "1.9.0" })
})

test("a PATH entry the agy installer left unexpanded still counts", () => {
  const env = { LOCALAPPDATA: "C:\\Users\\a\\AppData\\Local" }
  expect(searchPath("%LOCALAPPDATA%\\agy\\bin;C:\\Windows;%NOPE%\\bin", env)).toBe("C:\\Users\\a\\AppData\\Local\\agy\\bin;C:\\Windows;%NOPE%\\bin")
})

test("provider homes live in Skyra's data folder", () => {
  expect(providerHome("codex", { XDG_DATA_HOME: "/data" })).toBe("/data/skyra/providers/codex")
  expect(providerHome("agy", { HOME: "/home/x" })).toBe("/home/x/.local/share/skyra/providers/agy")
})
