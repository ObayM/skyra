import { homedir } from "node:os"
import { join } from "node:path"

export function apiData(env = process.env) {
  return env.SKYRA_DATA || join(env.XDG_DATA_HOME || join(env.HOME || homedir(), ".local/share"), "skyra")
}

export function parsed(data: string) {
  try {
    return JSON.parse(data)
  } catch {
    return null
  }
}
