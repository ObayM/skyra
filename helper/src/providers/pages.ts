import { readdirSync, readFileSync, realpathSync, statSync } from "node:fs"
import { extname, isAbsolute, join, relative, resolve, sep } from "node:path"
import { tool, z } from "../../vendor/agent.js"

export const maxPages = 4
export const listLimit = 200
export const maxTextBytes = 256_000
export const maxImageBytes = 5_000_000

const imageTypes: Record<string, string> = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp" }

const refuse = (text: string) => ({ content: [{ type: "text" as const, text }], isError: true })

export const isPdf = (path: string) => extname(path).toLowerCase() === ".pdf"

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

async function output(cmd: string[]) {
  try {
    const proc = Bun.spawn(cmd, { stdin: "ignore", stdout: "pipe", stderr: "pipe", timeout: 30_000, windowsHide: true })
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
  const { bytes, code } = await output(["pdfinfo", full])
  const match = /^Pages:\s+(\d+)/m.exec(new TextDecoder().decode(bytes))
  const pages = code === 0 && match ? Number(match[1]) : 0
  counted.set(full, { stamp, pages })
  return pages
}

async function renderPage(path: string, page: number) {
  const { bytes, error, code } = await output(["pdftoppm", "-png", "-scale-to", "1600", "-f", String(page), "-l", String(page), "-singlefile", resolve(path)])
  if (code !== 0 || bytes.length === 0) throw new Error(`page ${page}: ${error.trim() || `pdftoppm exited with ${code}`}`)
  return Buffer.from(bytes).toString("base64")
}

function walk(folder: string, at: string, found: string[]) {
  let entries
  try {
    entries = readdirSync(join(folder, at), { withFileTypes: true })
  } catch {
    return
  }
  entries.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
  for (const entry of entries) {
    if (found.length > listLimit) return
    if (entry.name.startsWith(".")) continue
    const path = at ? join(at, entry.name) : entry.name
    if (entry.isDirectory()) walk(folder, path, found)
    else found.push(path)
  }
}

export async function folderFiles(folder: string) {
  const found: string[] = []
  walk(folder, "", found)
  const files = await Promise.all(
    found.slice(0, listLimit).map(async path => {
      const pages = isPdf(path) ? await pageCount(join(folder, path)) : 0
      return pages ? `${path} (${pages} ${pages === 1 ? "page" : "pages"})` : path
    }),
  )
  return { files, cut: found.length > listLimit }
}

export type Listing = Awaited<ReturnType<typeof folderFiles>>

async function pageTexts(path: string, first: number, last: number) {
  const { bytes, error, code } = await output(["pdftotext", "-f", String(first), "-l", String(last), "-enc", "UTF-8", resolve(path), "-"])
  if (code !== 0) throw new Error(`pages ${first}-${last}: ${error.trim() || `pdftotext exited with ${code}`}`)
  return new TextDecoder().decode(bytes).split("\f").slice(0, last - first + 1).map(text => text.trim())
}

async function readPdf(path: string, name: string, pages: string, onRead: (first: number, last: number) => void, images: boolean) {
  const range = parseRange(pages, await pageCount(path))
  if (typeof range === "string") return refuse(range)
  onRead(range.first, range.last)
  const numbers = Array.from({ length: range.last - range.first + 1 }, (_, i) => range.first + i)
  const label = `${range.first === range.last ? `Page ${range.first}` : `Pages ${range.first}-${range.last}`} of ${name}`
  try {
    if (!images) {
      const texts = await pageTexts(path, range.first, range.last)
      if (!texts.some(Boolean)) return refuse(`${label} has no text layer, it is a scan, and this model can't take page images.`)
      const body = texts.map((text, i) => `[page ${numbers[i]}]\n${text || "(no text layer on this page)"}`).join("\n\n")
      return { content: [{ type: "text" as const, text: `${label}, as text, since this model can't take page images:\n\n${body}` }] }
    }
    const rendered = await Promise.all(numbers.map(page => renderPage(path, page)))
    return {
      content: [
        { type: "text" as const, text: `${label}.` },
        ...rendered.map(data => ({ type: "image" as const, data, mimeType: "image/png" })),
      ],
    }
  } catch (error) {
    return refuse(`Skyra could not read that page (${(error as Error).message}).`)
  }
}

function readWhole(path: string, name: string) {
  const mimeType = imageTypes[extname(path).toLowerCase()]
  const size = statSync(path).size
  if (size > (mimeType ? maxImageBytes : maxTextBytes)) return refuse(`${name} is too big to read here.`)
  const bytes = readFileSync(path)
  if (mimeType) return { content: [{ type: "image" as const, data: bytes.toString("base64"), mimeType }] }
  if (bytes.includes(0)) return refuse(`Skyra can only read PDFs, images and plain text files, and ${name} is none of these.`)
  return { content: [{ type: "text" as const, text: bytes.toString("utf8") }] }
}

async function noPages(path: string, name: string, times: number) {
  const call = `{"file": ${JSON.stringify(name)}, "pages": "1-2"}`
  if (times > 2) return `That is ${times} calls in a row to read_pages for ${name} without pages, and it can't work that way. Don't call it without pages again. Either call it with the pages you need, like ${call}, or answer the learner without the book.`
  const count = await pageCount(path)
  return `${name} is a PDF${count ? ` of ${count} pages` : ""}, and read_pages needs the pages you want from it. Call it again with pages, like ${call}. If you don't know where the topic is, the contents pages near the start say.`
}

export function readPagesTool(folder: string, onRead: (first: number, last: number) => void = () => {}) {
  let unpaged = 0
  return tool(
    "read_pages",
    `Read a file in the learner's subject folder. For a PDF give pages, one page ("3") or a short range ("3-5"), at most ${maxPages} pages a call, and you get the page images. A plain text file comes back as its text and an image as the image. Only read what the lesson needs next.`,
    {
      file: z.string().describe('The file\'s path in the subject folder, as listed, like "chem/lesson 1.pdf"'),
      pages: z.string().optional().describe('Needed for a PDF: one page like "3" or a range like "3-5", counting from 1'),
    },
    async ({ file, pages }, extra) => {
      const path = resolve(folder, file)
      if (!canRead(folder, path)) return refuse(`There is no file "${file}" in the subject folder.`)
      const name = relative(folder, path)
      if (isPdf(path) && !pages?.trim()) return refuse(await noPages(path, name, ++unpaged))
      unpaged = 0
      if (isPdf(path)) return readPdf(path, name, pages!, onRead, (extra as { images?: boolean } | undefined)?.images !== false)
      try {
        return readWhole(path, name)
      } catch (error) {
        return refuse(`Skyra could not read ${name} (${(error as Error).message}).`)
      }
    },
  )
}
