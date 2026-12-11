import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

export class RpcError extends Error {
  constructor(readonly code: number, message: string, readonly data?: unknown) {
    super(message)
  }
}

type Handlers = {
  notification: (method: string, params: any) => void
  request: (method: string, params: any) => unknown
}

export type Rpc = ReturnType<typeof spawnRpc>

const tailSize = 4000

export function spawnRpc(command: string[], cwd: string, env: Record<string, string | undefined>, handlers: Handlers, log: (...parts: unknown[]) => void) {
  const proc = Bun.spawn(command, { cwd, env, stdin: "pipe", stdout: "pipe", stderr: "pipe", windowsHide: true })
  const pending = new Map<number, { resolve: (v: any) => void; reject: (e: Error) => void }>()
  let nextId = 0
  let tail = ""
  let alive = true

  function write(message: object) {
    if (!alive) return
    try {
      proc.stdin.write(JSON.stringify({ jsonrpc: "2.0", ...message }) + "\n")
      proc.stdin.flush()
    } catch (error) {
      log("rpc write failed", error)
    }
  }

  async function answer(id: unknown, method: string, params: unknown) {
    try {
      write({ id, result: (await handlers.request(method, params)) ?? {} })
    } catch (error) {
      const code = error instanceof RpcError ? error.code : -32603
      write({ id, error: { code, message: (error as Error).message } })
    }
  }

  function dispatch(line: string) {
    let message: any
    try {
      message = JSON.parse(line)
    } catch {
      return log("rpc bad line", line.slice(0, 200))
    }
    const isRequest = typeof message?.method === "string"
    if (isRequest && message.id !== undefined && message.id !== null) return void answer(message.id, message.method, message.params)
    if (isRequest) return handlers.notification(message.method, message.params)
    const waiter = pending.get(message?.id)
    if (!waiter) return
    pending.delete(message.id)
    if (message.error) waiter.reject(new RpcError(message.error.code ?? -32603, message.error.message ?? "error", message.error.data))
    else waiter.resolve(message.result)
  }

  const reading = (async () => {
    const decoder = new TextDecoder()
    let buffer = ""
    for await (const chunk of proc.stdout) {
      buffer += decoder.decode(chunk, { stream: true })
      let newline
      while ((newline = buffer.indexOf("\n")) >= 0) {
        const line = buffer.slice(0, newline).trim()
        buffer = buffer.slice(newline + 1)
        if (line) dispatch(line)
      }
    }
  })().catch(error => log("rpc read failed", error))

  ;(async () => {
    const decoder = new TextDecoder()
    for await (const chunk of proc.stderr) tail = (tail + decoder.decode(chunk, { stream: true })).slice(-tailSize)
  })().catch(() => {})

  const exited = Promise.all([proc.exited, reading]).then(([code]) => {
    alive = false
    for (const waiter of pending.values()) waiter.reject(new RpcError(-32099, `process exited with ${code}`))
    pending.clear()
    return code
  })

  return {
    exited,
    request<T = any>(method: string, params: unknown = {}) {
      if (!alive) return Promise.reject(new RpcError(-32099, "process is not running"))
      const id = ++nextId
      return new Promise<T>((resolve, reject) => {
        pending.set(id, { resolve, reject })
        write({ id, method, params })
      })
    },
    notify(method: string, params: unknown = {}) {
      write({ method, params })
    },
    stderr: () => tail,
    kill() {
      alive = false
      proc.kill()
    },
  }
}

export async function probe<T>(command: string[], env: Record<string, string | undefined>, ask: (rpc: Rpc, cwd: string) => Promise<T>, log: (...parts: unknown[]) => void, timeout = 20_000) {
  const cwd = mkdtempSync(join(tmpdir(), "skyra-probe-"))
  let rpc: Rpc | null = null
  try {
    rpc = spawnRpc(command, cwd, env, { notification: () => {}, request: method => { throw new RpcError(-32601, `${method} is not supported by Skyra`) } }, log)
    return await Promise.race([ask(rpc, cwd), Bun.sleep(timeout).then(() => Promise.reject(new Error(`no answer in ${timeout / 1000} s`)))])
  } catch (error) {
    log("probe failed", command.join(" "), (error as Error).message)
    return null
  } finally {
    await dispose(rpc, cwd, log)
  }
}

export async function dispose(rpc: Rpc | null, dir: string | null, log: (...parts: unknown[]) => void) {
  rpc?.kill()
  if (!dir) return
  await Promise.race([rpc?.exited, Bun.sleep(3000)])
  try {
    rmSync(dir, { recursive: true, force: true })
  } catch (error) {
    log("could not remove", dir, (error as Error).message)
  }
}
