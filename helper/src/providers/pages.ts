import { basename, resolve } from "node:path"
import { tool, z } from "../../vendor/agent.js"

export const maxPages = 4

export type OpenBook = { path: string; pages: number }

const refuse = (text: string) => ({ content: [{ type: "text" as const, text }], isError: true })

export function parseRange(text: string, count: number) {
  const match = /^\s*(\d{1,5})\s*(?:-\s*(\d{1,5})\s*)?$/.exec(text)
  if (!match) return `Give pages as one number like "3" or a range like "3-5".`
  const first = Number(match[1])
  const last = Number(match[2] ?? match[1])
  if (first < 1 || last < first) return `Give pages as one number like "3" or a range like "3-5", lowest page first, counting from 1.`
  if (count > 0 && last > count) return `The book has ${count} pages.`
  if (last - first + 1 > maxPages) return `At most ${maxPages} pages a call. Ask for fewer.`
  return { first, last }
}

async function output(cmd: string[]) {
  const proc = Bun.spawn(cmd, { stdin: "ignore", stdout: "pipe", stderr: "pipe", timeout: 30_000 })
  const [bytes, error, code] = await Promise.all([new Response(proc.stdout).bytes(), new Response(proc.stderr).text(), proc.exited])
  return { bytes, error, code }
}

export async function pageCount(path: string) {
  const { bytes, code } = await output(["pdfinfo", resolve(path)])
  const match = /^Pages:\s+(\d+)/m.exec(new TextDecoder().decode(bytes))
  return code === 0 && match ? Number(match[1]) : 0
}

async function renderPage(path: string, page: number) {
  const { bytes, error, code } = await output(["pdftoppm", "-png", "-scale-to", "1600", "-f", String(page), "-l", String(page), "-singlefile", resolve(path)])
  if (code !== 0 || bytes.length === 0) throw new Error(`page ${page}: ${error.trim() || `pdftoppm exited with ${code}`}`)
  return Buffer.from(bytes).toString("base64")
}

export function readPagesTool(book: () => OpenBook | null, onRead: (first: number) => void = () => {}) {
  return tool(
    "read_pages",
    `Read pages of the book the learner opened, as page images. Ask for one page ("3") or a short range ("3-5"), at most ${maxPages} pages a call, and only what the lesson needs next.`,
    { pages: z.string().describe('One page like "3" or a range like "3-5", counting from 1') },
    async ({ pages }) => {
      const opened = book()
      if (!opened) return refuse("No book is open in this chat.")
      const range = parseRange(pages, opened.pages || (await pageCount(opened.path)))
      if (typeof range === "string") return refuse(range)
      onRead(range.first)
      const numbers = Array.from({ length: range.last - range.first + 1 }, (_, i) => range.first + i)
      try {
        const images = await Promise.all(numbers.map(page => renderPage(opened.path, page)))
        const label = range.first === range.last ? `Page ${range.first}` : `Pages ${range.first}-${range.last}`
        return {
          content: [
            { type: "text" as const, text: `${label} of ${basename(opened.path)}.` },
            ...images.map(data => ({ type: "image" as const, data, mimeType: "image/png" })),
          ],
        }
      } catch (error) {
        return refuse(`Skyra could not read that page (${(error as Error).message}).`)
      }
    },
  )
}
