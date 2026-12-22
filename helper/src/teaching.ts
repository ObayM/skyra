const teachSoFar = /"teach"\s*:\s*"((?:[^"\\\x00-\x1f]|\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4}))*)("?)/

export function teachIn(json: string): { text: string; whole: boolean } {
  const found = teachSoFar.exec(json)
  return found ? { text: JSON.parse(`"${found[1]}"`), whole: !!found[2] } : { text: "", whole: false }
}

export class Teaching {
  private tool = ""
  private shown = ""
  private failed = false
  private json: string | null = null
  private waiting: (() => void)[] = []

  constructor(
    private show: (text: string, first: boolean) => void,
    private told: () => void,
  ) {}

  begin(tool: string) {
    if (this.failed && tool !== this.tool) this.done()
    this.json = this.shown ? null : ""
    this.tool = this.shown ? this.tool : tool
  }

  stream(delta: string) {
    if (this.json === null) return
    this.json += delta
    const { text, whole } = teachIn(this.json)
    this.say(this.tool, text)
    if (!whole) return
    this.settle()
    this.told()
  }

  say(tool: string, text: string) {
    if (this.failed && tool === this.tool) return
    if (this.failed) this.done()
    const more = text.slice(this.shown.length)
    if (!more) return
    const first = !this.shown
    this.tool = tool
    this.shown = text
    this.show(more, first)
  }

  between(run: () => void) {
    if (this.json !== null && this.shown) this.waiting.push(run)
    else run()
  }

  private settle() {
    this.json = null
    this.waiting.splice(0).forEach(run => run())
  }

  miss() {
    this.failed = !!this.shown
  }

  done() {
    this.shown = ""
    this.failed = false
    this.settle()
  }
}
