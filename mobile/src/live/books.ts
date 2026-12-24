import type { Shelf } from "../../../helper/src/book.ts"
import type { Store } from "../data/store"

export type Reader = {
  count(url: string): Promise<number>
  draw(url: string, numbers: number[], side: number, quality: number): Promise<string[]>
  texts(url: string, first: number, last: number): Promise<string[]>
}

export type Cellar = {
  has(sha: string): string | null
  bring(sha: string): Promise<string>
  text(url: string): Promise<string>
  base64(url: string): Promise<string>
}

type Options = { store: Store; cellar: Cellar; reader: Reader; onFreeWifi: () => boolean }

const mostOnMobileData = 25_000_000

export function openBooks({ store, cellar, reader, onFreeWifi }: Options) {
  const coming = new Map<string, Promise<string>>()

  function bring(sha: string, size: number) {
    const here = cellar.has(sha)
    if (here) return Promise.resolve(here)
    if (size > mostOnMobileData && !onFreeWifi()) throw new Error(`it is ${Math.round(size / 1_000_000)} MB and the phone is on mobile data, so it can only be fetched on Wi-Fi`)
    const known = coming.get(sha)
    if (known) return known
    const next = cellar.bring(sha).finally(() => coming.delete(sha))
    coming.set(sha, next)
    return next
  }

  return function shelfOf(subject: string): Shelf | null {
    const books = new Map(store.books(subject).map(book => [book.path, book]))
    if (!books.size) return null
    const fetched = async (file: string) => {
      const { sha, size } = books.get(file)!
      return bring(sha, size)
    }
    return {
      files: [...books.keys()].sort((one, other) => one.localeCompare(other, undefined, { numeric: true })),
      async book(file) {
        const url = await fetched(file)
        const count = await reader.count(url)
        return {
          count: async () => count,
          texts: (first, last) => reader.texts(url, first, last),
          draw: (numbers, { side, quality }) => reader.draw(url, numbers, side, quality),
        }
      },
      async bytes(file) {
        const url = await fetched(file)
        return { size: books.get(file)!.size, text: () => cellar.text(url), base64: () => cellar.base64(url) }
      },
    }
  }
}
