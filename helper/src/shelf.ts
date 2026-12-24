import type { Look, Shelf } from "./book.ts"
import { fileFinder, imageType, isPdf, maxTextBytes, named, noPages, pageReader, readPdf, refuse, smallPage } from "./providers/pages.ts"

export function shelfTools({ files, book, bytes }: Shelf, onRead: (first: number, last: number) => void) {
  let unpaged = 0

  async function read(file: string, pages: string | undefined, images: boolean, look: Look) {
    if (isPdf(file)) {
      const opened = await book(file)
      if (!pages?.trim()) return refuse(await noPages(opened.count, file, ++unpaged))
      unpaged = 0
      return readPdf(opened, file, pages, onRead, images, look)
    }
    const opened = await bytes(file)
    const mimeType = imageType(file)
    if (mimeType) return { content: [{ type: "image" as const, data: await opened.base64(), mimeType }] }
    if (opened.size > maxTextBytes || !/\.(txt|md)$/i.test(file)) return refuse(`Skyra can only read PDFs, images and plain text files on the phone, and ${file} is none of these or too big.`)
    return { content: [{ type: "text" as const, text: await opened.text() }] }
  }

  return [
    pageReader(async ({ file, pages }, extra) => {
      if (!files.includes(file)) return refuse(`There is no file "${file}" in the subject folder.`)
      const { images, look } = (extra ?? {}) as { images?: boolean; look?: Look }
      return read(file, pages, images !== false, look ?? smallPage).catch(error => refuse(`Skyra could not open ${file} on the phone: ${(error as Error).message}. The learner can send a photo of the page instead.`))
    }),
    fileFinder(async words => named(files, words).slice(0, 30)),
  ]
}
