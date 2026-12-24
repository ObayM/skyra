import { mkdtempSync, readFileSync, realpathSync, rmSync, statSync } from "node:fs"
import { readdir } from "node:fs/promises"
import { tmpdir } from "node:os"
import { isAbsolute, join, relative, resolve, sep } from "node:path"
import { tool, z } from "../../vendor/agent.js"
import type { Book, Look } from "../book.ts"

export const maxPages = 4
export const listLimit = 200
const searchLimit = 100_000
const matchLimit = 30
export const maxTextBytes = 256_000
export const maxImageBytes = 5_000_000

const fullPage: Look = { side: 1600, quality: 0 }
export const smallPage: Look = { side: 1100, quality: 80 }

const imageTypes: Record<string, string> = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp" }

export const refuse = (text: string) => ({ content: [{ type: "text" as const, text }], isError: true })

export const isPdf = (path: string) => /.\.pdf$/i.test(path)
export const imageType = (path: string) => imageTypes[/.(\.\w+)$/.exec(path)?.[1]?.toLowerCase() ?? ""]

export function canRead(folder: string | null, path: unknown) {
  if (!folder || typeof path !== "string" || !isAbsolute(path)) return false
  try {
    const inside = relative(realpathSync(folder), realpathSync(path))
    return inside !== "" && !isAbsolute(inside) && !inside.split(sep).some(part => part.startsWith("."))
  } catch {
    return false
  }
}

export function parseRange(text: string, count: number) {
  const match = /^\s*(\d{1,5})\s*(?:-\s*(\d{1,5})\s*)?$/.exec(text)
  if (!match) return `Give pages as one number like "3" or a range like "3-5".`
  const first = Number(match[1])
  const last = Number(match[2] ?? match[1])
  if (first < 1 || last < first) return `Give pages as one number like "3" or a range like "3-5", lowest page first, counting from 1.`
  if (count > 0 && last > count) return `The file has ${count} pages.`
  if (last - first + 1 > maxPages) return `At most ${maxPages} pages a call. Ask for fewer.`
  return { first, last }
}

export const figureTool = () => process.env.SKYRA_FIGURE || "skyra-figure"

async function figure(args: string[]) {
  try {
    const proc = Bun.spawn([figureTool(), ...args], { stdin: "ignore", stdout: "pipe", stderr: "pipe", timeout: 30_000, windowsHide: true })
    const [bytes, error, code] = await Promise.all([new Response(proc.stdout).bytes(), new Response(proc.stderr).text(), proc.exited])
    return { bytes, error, code }
  } catch (error) {
    return { bytes: new Uint8Array(), error: String(error), code: -1 }
  }
}

const counted = new Map<string, { stamp: string; pages: number }>()

export async function pageCount(path: string) {
  const full = resolve(path)
  const stat = statSync(full, { throwIfNoEntry: false })
  const stamp = stat ? `${stat.mtimeMs}:${stat.size}` : ""
  const known = counted.get(full)
  if (known && known.stamp === stamp) return known.pages
  const { bytes, code } = await figure(["--count", full])
  const pages = code === 0 ? Number.parseInt(new TextDecoder().decode(bytes), 10) || 0 : 0
  counted.set(full, { stamp, pages })
  return pages
}

async function renderPages(path: string, numbers: number[], look: Look) {
  const work = mkdtempSync(join(tmpdir(), "skyra-pages-"))
  try {
    const { error, code } = await figure(["--pages", work, "--page", String(numbers[0]), "--last", String(numbers.at(-1)), "--side", String(look.side), "--quality", String(look.quality), resolve(path)])
    if (code !== 0) throw new Error(error.trim() || `the page tool exited with ${code}`)
    return numbers.map(page => readFileSync(join(work, `${page}.${look.quality ? "jpg" : "png"}`)).toString("base64"))
  } finally {
    rmSync(work, { recursive: true, force: true })
  }
}

const byName = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true })
const teachable = (path: string) => isPdf(path) || !!imageType(path) || /\.(txt|md)$/i.test(path)
const changed = (path: string) => statSync(path, { throwIfNoEntry: false })?.mtimeMs ?? 0

async function walk(folder: string, enough: number) {
  const found: string[] = []
  const folders = [""]
  for (const at of folders) {
    if (found.length > enough) return { found, cut: true }
    const entries = await readdir(join(folder, at), { withFileTypes: true }).catch(() => [])
    for (const entry of entries) {
      if (entry.name.startsWith(".")) continue
      const path = at ? join(at, entry.name) : entry.name
      if (entry.isDirectory()) folders.push(path)
      else found.push(path)
    }
  }
  return { found, cut: found.length > enough }
}

function newest(folder: string, paths: string[]) {
  const ranked = paths.map(path => ({ path, teachable: teachable(path), at: changed(join(folder, path)) }))
  return ranked.sort((a, b) => Number(b.teachable) - Number(a.teachable) || b.at - a.at).map(({ path }) => path)
}

const withPages = (folder: string, paths: string[]) =>
  Promise.all(
    paths.map(async path => {
      const pages = isPdf(path) ? await pageCount(join(folder, path)) : 0
      return pages ? `${path} (${pages} ${pages === 1 ? "page" : "pages"})` : path
    }),
  )

export async function folderFiles(folder: string) {
  const { found, cut } = await walk(folder, listLimit)
  const listed = cut ? newest(folder, found).slice(0, listLimit) : found
  return { files: await withPages(folder, listed.sort(byName)), cut }
}

const wordsOf = (text: string) => text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean)

export function named(paths: string[], text: string) {
  const words = wordsOf(text)
  const scored = paths.map(path => {
    const whole = new Set(wordsOf(path))
    return { path, score: words.reduce((sum, word) => sum + (whole.has(word) ? 2 : Number(path.toLowerCase().includes(word))), 0) }
  })
  const best = Math.max(0, ...scored.map(({ score }) => score))
  return best ? scored.filter(({ score }) => score === best).map(({ path }) => path) : []
}

export async function findFiles(folder: string, text: string) {
  const { found } = await walk(folder, searchLimit)
  return withPages(folder, newest(folder, named(found, text)).slice(0, matchLimit))
}

export const findFilesTool = (folder: string) => fileFinder(words => findFiles(folder, words))

export function fileFinder(find: (words: string) => Promise<string[]>) {
  return tool(
    "find_files",
    "Find files anywhere in the learner's subject folder by words from their names. Use it when the file you need is not in your list, before you say it isn't there.",
    {
      words: z.string().describe('Words from the file\'s name, like "prolapse" or "abnormal labor"'),
    },
    async ({ words }) => {
      const files = await find(words)
      return { content: [{ type: "text" as const, text: files.length ? files.map(file => `- ${file}`).join("\n") : `No file in the folder has "${words}" in its name. Try another word, or its name in another language.` }] }
    },
  )
}

export type Listing = Awaited<ReturnType<typeof folderFiles>>

async function pageTexts(path: string, first: number, last: number) {
  const { bytes, error, code } = await figure(["--text", "--page", String(first), "--last", String(last), resolve(path)])
  if (code !== 0) throw new Error(error.trim() || `the page tool exited with ${code}`)
  return new TextDecoder().decode(bytes).split("\f").slice(0, last - first + 1).map(text => text.trim())
}

export async function readPdf(book: Book, name: string, pages: string, onRead: (first: number, last: number) => void, images: boolean, look: Look) {
  const range = parseRange(pages, await book.count())
  if (typeof range === "string") return refuse(range)
  onRead(range.first, range.last)
  const numbers = Array.from({ length: range.last - range.first + 1 }, (_, i) => range.first + i)
  const label = `${range.first === range.last ? `Page ${range.first}` : `Pages ${range.first}-${range.last}`} of ${name}`
  try {
    if (!images) {
      const texts = await book.texts(range.first, range.last)
      if (!texts.some(Boolean)) return refuse(`${label} has no text layer, it is a scan, and this model can't take page images.`)
      const body = texts.map((text, i) => `[page ${numbers[i]}]\n${text || "(no text layer on this page)"}`).join("\n\n")
      return { content: [{ type: "text" as const, text: `${label}, as text, since this model can't take page images:\n\n${body}` }] }
    }
    const rendered = await book.draw(numbers, look)
    return {
      content: [
        { type: "text" as const, text: `${label}.` },
        ...rendered.map(data => ({ type: "image" as const, data, mimeType: look.quality ? "image/jpeg" : "image/png" })),
      ],
    }
  } catch (error) {
    return refuse(`Skyra could not read that page (${(error as Error).message}).`)
  }
}

function readWhole(path: string, name: string) {
  const mimeType = imageType(path)
  const size = statSync(path).size
  if (size > (mimeType ? maxImageBytes : maxTextBytes)) return refuse(`${name} is too big to read here.`)
  const bytes = readFileSync(path)
  if (mimeType) return { content: [{ type: "image" as const, data: bytes.toString("base64"), mimeType }] }
  if (bytes.includes(0)) return refuse(`Skyra can only read PDFs, images and plain text files, and ${name} is none of these.`)
  return { content: [{ type: "text" as const, text: bytes.toString("utf8") }] }
}

export async function noPages(count: () => Promise<number>, name: string, times: number) {
  const call = `{"file": ${JSON.stringify(name)}, "pages": "1-2"}`
  if (times > 2) return `That is ${times} calls in a row to read_pages for ${name} without pages, and it can't work that way. Don't call it without pages again. Either call it with the pages you need, like ${call}, or answer the learner without the book.`
  const pages = await count()
  return `${name} is a PDF${pages ? ` of ${pages} pages` : ""}, and read_pages needs the pages you want from it. Call it again with pages, like ${call}. If you don't know where the topic is, the contents pages near the start say.`
}

type ReadPages = (asked: { file: string; pages?: string }, extra: unknown) => Promise<object>

export const pageReader = (read: ReadPages) =>
  tool(
    "read_pages",
    `Read a file in the learner's subject folder. For a PDF give pages, one page ("3") or a short range ("3-5"), at most ${maxPages} pages a call, and you get the page images. A plain text file comes back as its text and an image as the image. Only read what the lesson needs next.`,
    {
      file: z.string().describe('The file\'s path in the subject folder, as listed, like "chem/lesson 1.pdf"'),
      pages: z.string().optional().describe('Needed for a PDF: one page like "3" or a range like "3-5", counting from 1'),
    },
    read as never,
  )

const bookAt = (path: string): Book => ({ count: () => pageCount(path), texts: (first, last) => pageTexts(path, first, last), draw: (numbers, look) => renderPages(path, numbers, look) })

export function readPagesTool(folder: string, onRead: (first: number, last: number) => void = () => {}) {
  let unpaged = 0
  return pageReader(async ({ file, pages }, extra) => {
    const path = resolve(folder, file)
    if (!canRead(folder, path)) return refuse(`There is no file "${file}" in the subject folder.`)
    const name = relative(folder, path)
    if (isPdf(path) && !pages?.trim()) return refuse(await noPages(() => pageCount(path), name, ++unpaged))
    unpaged = 0
    const { images, look } = (extra ?? {}) as { images?: boolean; look?: Look }
    if (isPdf(path)) return readPdf(bookAt(path), name, pages!, onRead, images !== false, look ?? fullPage)
    try {
      return readWhole(path, name)
    } catch (error) {
      return refuse(`Skyra could not read ${name} (${(error as Error).message}).`)
    }
  })
}
