import type { Store } from "./data/store"

type Pictures = Pick<Store, "pictureUrl">

export function withPictures<T>(store: Pictures, value: T): T {
  if (Array.isArray(value)) return value.map(item => withPictures(store, item)) as T
  if (!value || typeof value !== "object") return value
  const found = Object.entries(value).map(([key, inside]) => [key, key === "src" ? located(store, inside) : withPictures(store, inside)])
  return Object.fromEntries(found)
}

const located = (store: Pictures, src: unknown) =>
  typeof src === "string" && src.startsWith("/") ? (store.pictureUrl(src.replace(/^\/(figures\/)?/, "")) ?? src) : src

export function openDrawn(store: Pictures, ask: (src: string) => Promise<string | null>, onFound: () => void) {
  const drawn = new WeakMap<object, object>()
  const sent = new Map<string, string | undefined>()

  function find(name = "") {
    const url = store.pictureUrl(name) ?? sent.get(name)
    if (url || sent.has(name)) return url
    sent.set(name, undefined)
    ask(`/${name}`).then(found => {
      if (!found) return
      sent.set(name, found)
      onFound()
    })
  }

  return function draw<T extends object>(message: T): T {
    if (drawn.has(message)) return drawn.get(message) as T
    let whole = true
    const pictureUrl = (name?: string) => {
      const url = find(name)
      whole &&= !!url
      return url
    }
    const { photo } = message as { photo?: { name: string } }
    const shown = { ...withPictures({ pictureUrl }, message), ...(photo ? { photo: { ...photo, src: pictureUrl(photo.name) } } : {}) } as T
    if (whole) drawn.set(message, shown)
    return shown
  }
}
