import type { Store } from "./data/store"

export function withPictures<T>(store: Pick<Store, "pictureUrl">, value: T): T {
  if (Array.isArray(value)) return value.map(item => withPictures(store, item)) as T
  if (!value || typeof value !== "object") return value
  const found = Object.entries(value).map(([key, inside]) => [key, key === "src" ? located(store, inside) : withPictures(store, inside)])
  return Object.fromEntries(found)
}

const located = (store: Pick<Store, "pictureUrl">, src: unknown) =>
  typeof src === "string" && src.startsWith("/") ? (store.pictureUrl(src.replace(/^\/(figures\/)?/, "")) ?? src) : src
