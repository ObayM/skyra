import type { Subprocess } from "bun"
import { join } from "node:path"
import { parsed } from "./data.ts"

const patience = 5_000

export class Child {
  private process: Subprocess<"pipe", "pipe", "ignore"> | null = null

  constructor(
    private readonly command: string[],
    private readonly dir: string,
    private readonly heard: (message: any) => void,
    private readonly ended: () => void,
  ) {}

  write(message: object) {
    const { stdin } = (this.process ??= this.start())
    stdin.write(JSON.stringify(message) + "\n")
    stdin.flush()
  }

  stop() {
    const old = this.process
    this.process = null
    if (!old) return
    old.stdin.end()
    const kill = setTimeout(() => old.kill("SIGKILL"), patience)
    old.exited.then(() => clearTimeout(kill))
    this.ended()
  }

  private start() {
    const child = Bun.spawn(this.command, {
      cwd: join(import.meta.dir, ".."),
      env: { ...process.env, SKYRA_DATA: this.dir },
      stdin: "pipe",
      stdout: "pipe",
      stderr: "ignore",
      windowsHide: true,
    })
    this.read(child)
    return child
  }

  private async read(child: Subprocess<"pipe", "pipe", "ignore">) {
    const decoder = new TextDecoder()
    let rest = ""
    for await (const bytes of child.stdout) {
      const lines = (rest + decoder.decode(bytes, { stream: true })).split("\n")
      rest = lines.pop()!
      for (const line of lines) if (this.process === child) this.heard(parsed(line))
    }
    if (this.process !== child) return
    this.process = null
    this.ended()
  }
}
