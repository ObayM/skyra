import type { HostMessage } from "../../../helper/src/wire.ts"
import type { Link } from "./link"

export function openPictures(link: Link, newId: () => string) {
  const asked = new Map<string, { src: string; answer: (url: string | null) => void }>()
  const known = new Map<string, Promise<string | null>>()

  link.onState(({ phase }) => {
    if (phase === "ready") for (const [id, { src }] of asked) link.post({ type: "picture", id, src })
  })

  function ask(src: string) {
    const id = newId()
    link.post({ type: "picture", id, src })
    return new Promise<string | null>(answer => asked.set(id, { src, answer }))
  }

  return {
    hear(message: Extract<HostMessage, { type: "picture" }>) {
      asked.get(message.id)?.answer("missing" in message ? null : `data:${message.mime};base64,${message.data}`)
      asked.delete(message.id)
    },
    get(src: string) {
      if (!known.has(src)) known.set(src, ask(src))
      return known.get(src)!
    },
  }
}
