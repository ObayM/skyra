import { afterAll, expect, test } from "bun:test"
import { writeFileSync } from "node:fs"
import { join } from "node:path"
import { startMcpServer } from "../src/providers/mcp-http.ts"
import { maxPages, parseRange, readPagesTool } from "../src/providers/pages.ts"
import { removeTempDirs, tempDir } from "./fakes/kit.ts"
import { makePdf } from "./pdf.ts"

const folder = tempDir("skyra-pages-test-")
const book = join(folder, "book.pdf")
const grades = join(folder, "grades.pdf")
writeFileSync(book, makePdf(["BOOK PAGE ONE", "BOOK PAGE TWO", "BOOK PAGE THREE"]))
writeFileSync(grades, makePdf(["GRADES SECRET"]))
writeFileSync(join(folder, "grades.txt"), "GRADES SECRET")

async function render(path: string, page: number) {
  const proc = Bun.spawn(["pdftoppm", "-png", "-scale-to", "1600", "-f", String(page), "-l", String(page), "-singlefile", path], { stdout: "pipe" })
  return Buffer.from(await new Response(proc.stdout).bytes()).toString("base64")
}

const images = (result: any) => result.content.filter((c: any) => c.type === "image").map((c: any) => c.data)

test("ranges", () => {
  expect(parseRange("3", 10)).toEqual({ first: 3, last: 3 })
  expect(parseRange(" 2 - 4 ", 10)).toEqual({ first: 2, last: 4 })
  expect(parseRange(`1-${maxPages}`, 10)).toEqual({ first: 1, last: maxPages })
  expect(parseRange(`1-${maxPages + 1}`, 10)).toContain("At most")
  expect(parseRange("4", 3)).toBe("The book has 3 pages.")
  for (const bad of ["0", "0-2", "3-1", "", "abc", "1,2", "1-2-3", "-1", "2.5", "123456", "../grades.pdf", "/etc/passwd", "grades.txt", "1 2"]) expect(parseRange(bad, 10)).toBeString()
})

test("renders the opened book's pages as PNG images", async () => {
  const reads: number[] = []
  const pages = readPagesTool(() => ({ path: book, pages: 3 }), first => reads.push(first))
  const one = await pages.handler({ pages: "2" }, {})
  expect(one.isError).toBeUndefined()
  expect(one.content[0]).toEqual({ type: "text", text: "Page 2 of book.pdf." })
  expect(one.content[1].mimeType).toBe("image/png")
  expect(Buffer.from(images(one)[0], "base64").subarray(0, 4)).toEqual(Buffer.from([0x89, 0x50, 0x4e, 0x47]))
  expect(images(one)[0]).toBe(await render(book, 2))
  expect(images(await pages.handler({ pages: "1-3" }, {}))).toHaveLength(3)
  expect(reads).toEqual([2, 1])
})

test("refuses bad ranges, too many pages and pages past the end", async () => {
  const pages = readPagesTool(() => ({ path: book, pages: 0 }))
  for (const range of ["4", "0", "abc", "1-9", grades]) {
    const result = await pages.handler({ pages: range }, {})
    expect(result.isError).toBe(true)
    expect(images(result)).toEqual([])
  }
})

test("refuses when no book is open, and when the book can't be rendered", async () => {
  expect((await readPagesTool(() => null).handler({ pages: "1" }, {})).content[0].text).toBe("No book is open in this chat.")
  const broken = await readPagesTool(() => ({ path: join(folder, "grades.txt"), pages: 1 })).handler({ pages: "1" }, {})
  expect(broken.isError).toBe(true)
  expect(broken.content[0].text).toContain("could not read")
})

const server = startMcpServer()
afterAll(() => {
  server.stop()
  removeTempDirs()
})

test("over MCP it takes only a page range, and a path from the agent is ignored", async () => {
  const route = server.open([readPagesTool(() => ({ path: book, pages: 3 }))])
  const headers = { authorization: `Bearer ${route.token}`, "content-type": "application/json", accept: "application/json, text/event-stream" }
  const call = async (method: string, params: object) => (await (await fetch(server.url, { method: "POST", headers, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) })).json()).result
  const [listed] = (await call("tools/list", {})).tools
  expect(listed.name).toBe("read_pages")
  expect(Object.keys(listed.inputSchema.properties)).toEqual(["pages"])
  const result = await call("tools/call", { name: "read_pages", arguments: { pages: "1", path: grades, file: grades, book: grades } })
  expect(images(result)).toEqual([await render(book, 1)])
  expect(images(result)[0]).not.toBe(await render(grades, 1))
  const missing = await call("tools/call", { name: "read_pages", arguments: { path: grades } })
  expect(images(missing ?? { content: [] })).toEqual([])
})
