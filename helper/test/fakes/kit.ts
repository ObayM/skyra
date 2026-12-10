import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

export const fakeCodex = [process.execPath, join(import.meta.dir, "codex.ts")]
export const fakeAgy = [process.execPath, join(import.meta.dir, "agy.ts")]

const made: string[] = []

export function removeTempDirs() {
  made.splice(0).forEach(dir => rmSync(dir, { recursive: true, force: true }))
}

export function tempDir(prefix: string) {
  const dir = mkdtempSync(join(tmpdir(), prefix))
  made.push(dir)
  return dir
}

export function fakeHome(prefix: string, setup: object = {}) {
  const home = tempDir(prefix)
  writeFileSync(join(home, "fake.json"), JSON.stringify(setup))
  return home
}

export function fakeLog(home: string): any[] {
  const file = join(home, "fake-log.jsonl")
  return existsSync(file) ? readFileSync(file, "utf8").trim().split("\n").map(line => JSON.parse(line)) : []
}

export const sent = (home: string, method: string) => fakeLog(home).filter(e => e.in?.method === method).map(e => e.in.params)

export function collector() {
  const events: any[] = []
  const waiters: { test: (m: any) => boolean; resolve: (m: any) => void }[] = []
  return {
    events,
    emit(message: any) {
      events.push(message)
      for (const w of [...waiters]) if (w.test(message)) waiters.splice(waiters.indexOf(w), 1) && w.resolve(message)
    },
    waitFor(test: (m: any) => boolean, timeout = 8000) {
      const hit = events.find(test)
      if (hit) return Promise.resolve(hit)
      return new Promise<any>((resolve, reject) => {
        waiters.push({ test, resolve })
        setTimeout(() => reject(new Error(`timed out; saw ${JSON.stringify(events)}`)), timeout)
      })
    },
    text: () => events.filter(e => e.type === "text").map(e => e.delta).join(""),
    of: (type: string) => events.filter(e => e.type === type),
  }
}
