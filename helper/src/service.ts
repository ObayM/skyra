import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { homedir } from "node:os"
import { join } from "node:path"
import { apiData } from "./data.ts"

type Env = Record<string, string | undefined>
type Setup = { folder: string; systemctl: string; unit: string }

const name = "skyra-host.service"
const passedOn = ["PATH", "SKYRA_SERVER", "LIMN", "SKYRA_FIGURE", "SKYRA_CODEX", "SKYRA_AGY"]

const quoted = (text: string) => `"${text.replace(/[\\"]/g, "\\$&").replaceAll("%", "%%")}"`
const argument = (text: string) => quoted(text).replaceAll("$", "$$$$")

export function unitOf(bun: string, script: string, env: Env) {
  const set = Object.entries(env).filter(([, value]) => value && !/[\r\n]/.test(value))
  return `[Unit]
Description=Skyra lessons on the phone

[Service]
ExecStart=${argument(bun)} --smol ${argument(script)}
${set.map(([key, value]) => `Environment=${quoted(`${key}=${value}`)}`).join("\n")}
Restart=on-failure
RestartSec=10

[Install]
WantedBy=default.target
`
}

export class Service {
  private last = Promise.resolve()

  constructor(private readonly setup: Setup) {}

  keep(wanted: boolean) {
    const next = this.last.then(() => (wanted ? this.install() : this.remove()))
    this.last = next.catch(() => {})
    return next
  }

  private get file() {
    return join(this.setup.folder, name)
  }

  private async install() {
    if (existsSync(this.file) && readFileSync(this.file, "utf8") === this.setup.unit) return
    mkdirSync(this.setup.folder, { recursive: true })
    writeFileSync(this.file, this.setup.unit)
    try {
      await this.systemctl("daemon-reload")
      await this.systemctl("enable", name)
      await this.systemctl("restart", name)
    } catch (error) {
      rmSync(this.file)
      throw error
    }
  }

  private async remove() {
    if (!existsSync(this.file)) return
    await this.systemctl("disable", "--now", name).finally(() => rmSync(this.file))
    await this.systemctl("daemon-reload")
  }

  private async systemctl(...args: string[]) {
    const code = await Bun.spawn([this.setup.systemctl, "--user", ...args], { stdin: "ignore", stdout: "ignore", stderr: "ignore" }).exited
    if (code) throw new Error(`systemctl ${args[0]} gave ${code}`)
  }
}

// An AppImage is mounted somewhere new on each run, and a scratch data folder means a test run.
export const canServe = (env: Env, platform = process.platform) =>
  platform === "linux" && !env.APPIMAGE && apiData(env as NodeJS.ProcessEnv) === apiData({ ...env, SKYRA_DATA: "" } as NodeJS.ProcessEnv)

function ours() {
  const env = Object.fromEntries(passedOn.map(key => [key, process.env[key]]))
  return new Service({
    folder: join(process.env.XDG_CONFIG_HOME || join(homedir(), ".config"), "systemd/user"),
    systemctl: "systemctl",
    unit: unitOf(process.execPath, join(import.meta.dir, "host.ts"), { SKYRA_DATA: apiData(), ...env }),
  })
}

let service: Service | null = null

export async function keepService(wanted: boolean) {
  if (canServe(process.env)) await (service ??= ours()).keep(wanted)
}
