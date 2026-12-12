import { existsSync, readdirSync } from "node:fs"
import { homedir } from "node:os"
import { join } from "node:path"

export type Found = { path: string; version: string }

type Where = { setting?: string | null; home?: string; path?: string; localAppData?: string }

type Version = [number, number, number]

const minimum: Record<"codex" | "agy", Version> = { codex: [0, 174, 0], agy: [1, 5, 1] }

const versionPatterns = {
  codex: /^codex-cli (\d+)\.(\d+)\.(\d+)(?:-[\w.]+)?\s*$/,
  agy: /^(\d+)\.(\d+)\.(\d+)(?:-[\w.]+)?\s*$/,
}

const exe = (name: string) => (process.platform === "win32" ? `${name}.exe` : name)

export const searchPath = (path = process.env.PATH ?? "", env: Record<string, string | undefined> = process.env) =>
  path.replace(/%([^%;]+)%/g, (token, name) => env[name] ?? token)

const serverArgs = { codex: ["app-server", "--help"], agy: ["acp", "--help"] }

async function run(cmd: string[]) {
  try {
    const proc = Bun.spawn(cmd, { stdin: "ignore", stdout: "pipe", stderr: "ignore", timeout: 15_000, windowsHide: true })
    const [text, code] = await Promise.all([new Response(proc.stdout).text(), proc.exited])
    return { text, code }
  } catch {
    return { text: "", code: -1 }
  }
}

function atLeast(version: Version, floor: Version) {
  for (let i = 0; i < 3; i++) if (version[i] !== floor[i]) return version[i] > floor[i]
  return true
}

export async function check(kind: "codex" | "agy", path: string): Promise<(Found & { parts: Version }) | null> {
  if (!existsSync(path)) return null
  const { text, code } = await run([path, "--version"])
  const match = code === 0 ? versionPatterns[kind].exec(text.trim()) : null
  if (!match) return null
  const parts = [Number(match[1]), Number(match[2]), Number(match[3])] as Version
  if (!atLeast(parts, minimum[kind])) return null
  if ((await run([path, ...serverArgs[kind]])).code !== 0) return null
  return { path, version: text.trim().replace(/^codex-cli /, ""), parts }
}

function vscodeCodex(home: string) {
  const roots = [".vscode/extensions", ".vscode-insiders/extensions"].map(dir => join(home, dir))
  return roots.flatMap(root => {
    try {
      return readdirSync(root)
        .filter(name => name.startsWith("openai.chatgpt-"))
        .map(name => join(root, name, "bin/linux-x86_64/codex"))
    } catch {
      return []
    }
  })
}

async function first(kind: "codex" | "agy", candidates: (string | null | undefined)[]) {
  for (const path of candidates) {
    if (!path) continue
    const found = await check(kind, path)
    if (found) return { path: found.path, version: found.version }
  }
  return null
}

async function newest(kind: "codex" | "agy", paths: string[]) {
  const found = (await Promise.all(paths.map(path => check(kind, path)))).filter(f => !!f)
  found.sort((a, b) => (atLeast(a.parts, b.parts) ? -1 : 1))
  return found[0] ? { path: found[0].path, version: found[0].version } : null
}

const codexPaths = ({ setting, home = homedir(), path = process.env.PATH }: Where) => [setting, Bun.which("codex", { PATH: searchPath(path) }), join(home, ".local/bin", exe("codex"))]

const agyPaths = ({ setting, home = homedir(), path = process.env.PATH, localAppData = process.env.LOCALAPPDATA }: Where) => [
  setting,
  Bun.which("agy", { PATH: searchPath(path) }),
  join(home, ".local/bin", exe("agy")),
  localAppData && join(localAppData, "agy", "bin", "agy.exe"),
]

export async function findCodex(where: Where = {}): Promise<Found | null> {
  return (await first("codex", codexPaths(where))) ?? (await newest("codex", vscodeCodex(where.home ?? homedir())))
}

export function spot(kind: "codex" | "agy", where: Where = {}) {
  const paths = kind === "codex" ? [...codexPaths(where), ...vscodeCodex(where.home ?? homedir())] : agyPaths(where)
  return paths.filter(path => !!path && existsSync(path)).join("\n")
}

export function findDesktopClaude(localAppData = process.env.LOCALAPPDATA) {
  const root = localAppData && join(localAppData, "Claude-Data")
  if (!root || !existsSync(root)) return null
  const version = (path: string) => path.split(/[\\/]/)[2]
  const newest = [...new Bun.Glob("*/claude-code/*/*/claude.exe").scanSync({ cwd: root })].sort((a, b) => Bun.semver.order(version(a), version(b))).at(-1)
  return newest ? join(root, newest) : null
}

export async function findAgy(where: Where = {}): Promise<Found | null> {
  return first("agy", agyPaths(where))
}

export function providerHome(name: "codex" | "agy", env = process.env) {
  const data = env.XDG_DATA_HOME || join(env.HOME || homedir(), ".local/share")
  return join(data, "skyra", "providers", name)
}
