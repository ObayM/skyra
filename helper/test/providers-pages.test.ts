import { afterAll, expect, test } from "bun:test"
import { mkdirSync, readFileSync, rmSync, statSync, symlinkSync, utimesSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { startMcpServer } from "../src/providers/mcp-http.ts"
import { canRead, findFiles, folderFiles, listLimit, maxPages, pageCount, parseRange, readPagesTool } from "../src/providers/pages.ts"
import { subjectContext } from "../src/teacher.ts"
import { figureBinary, removeTempDirs, tempDir } from "./fakes/kit.ts"
import { makePdf } from "./pdf.ts"

process.env.SKYRA_FIGURE = figureBinary

const outside = tempDir("skyra-pages-outside-")
const folder = tempDir("skyra-pages-test-")
const book = join(folder, "book.pdf")
writeFileSync(book, makePdf(["BOOK PAGE ONE", "BOOK PAGE TWO", "BOOK PAGE THREE"]))
mkdirSync(join(folder, "notes"))
writeFileSync(join(folder, "notes/summary.txt"), "Kepler: T^2 = r^3")
writeFileSync(join(folder, "diagram.png"), Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]))
writeFileSync(join(folder, "data.bin"), Buffer.from([1, 0, 2]))
writeFileSync(join(outside, "grades.pdf"), makePdf(["GRADES SECRET"]))
writeFileSync(join(outside, "grades.txt"), "GRADES SECRET")
symlinkSync(join(outside, "grades.txt"), join(folder, "escape.txt"))
symlinkSync(book, join(folder, "alias.pdf"))
mkdirSync(join(folder, ".ssh"))
writeFileSync(join(folder, ".ssh/id_ed25519"), "KEY SECRET")
writeFileSync(join(folder, ".env"), "TOKEN SECRET")
symlinkSync(join(folder, ".env"), join(folder, "settings.txt"))

async function render(path: string, page: number) {
  const dir = tempDir("skyra-pages-render-")
  await Bun.spawn([figureBinary, "--pages", dir, "--page", String(page), path]).exited
  return readFileSync(join(dir, `${page}.png`)).toString("base64")
}

const images = (result: any) => result.content.filter((c: any) => c.type === "image").map((c: any) => c.data)
const read = (file: string, pages?: string) => readPagesTool(folder).handler({ file, pages }, {})

test("ranges", () => {
  expect(parseRange("3", 10)).toEqual({ first: 3, last: 3 })
  expect(parseRange(" 2 - 4 ", 10)).toEqual({ first: 2, last: 4 })
  expect(parseRange(`1-${maxPages}`, 10)).toEqual({ first: 1, last: maxPages })
  expect(parseRange(`1-${maxPages + 1}`, 10)).toContain("At most")
  expect(parseRange("4", 3)).toBe("The file has 3 pages.")
  for (const bad of ["0", "0-2", "3-1", "", "abc", "1,2", "1-2-3", "-1", "2.5", "123456", "../grades.pdf", "/etc/passwd", "grades.txt", "1 2"]) expect(parseRange(bad, 10)).toBeString()
})

test("a Read inside the folder is allowed, outside it denied, and a symlink that escapes denied", () => {
  expect(canRead(folder, book)).toBe(true)
  expect(canRead(folder, join(folder, "notes/summary.txt"))).toBe(true)
  expect(canRead(folder, join(folder, "alias.pdf"))).toBe(true)
  expect(canRead(folder, join(outside, "grades.txt"))).toBe(false)
  expect(canRead(folder, join(folder, "../", outside.split("/").at(-1)!, "grades.txt"))).toBe(false)
  expect(canRead(folder, join(folder, "escape.txt"))).toBe(false)
  expect(canRead(folder, "book.pdf")).toBe(false)
  expect(canRead(folder, join(folder, "missing.pdf"))).toBe(false)
  expect(canRead(folder, folder)).toBe(false)
  expect(canRead(null, book)).toBe(false)
  expect(canRead(folder, undefined)).toBe(false)
  expect(canRead(`${folder}-other`, book)).toBe(false)
})

test("a dot file or anything in a dot folder inside the folder is denied", () => {
  expect(canRead(folder, join(folder, ".env"))).toBe(false)
  expect(canRead(folder, join(folder, ".ssh/id_ed25519"))).toBe(false)
  expect(canRead(folder, join(folder, ".ssh"))).toBe(false)
  expect(canRead(folder, join(folder, "settings.txt"))).toBe(false)
  expect(canRead(folder, join(folder, "notes/../.env"))).toBe(false)
})

test("the file list has relative paths and page counts, skips dot entries and is capped", async () => {
  mkdirSync(join(folder, ".skyra"), { recursive: true })
  writeFileSync(join(folder, ".skyra/memory.md"), "notes")
  writeFileSync(join(folder, ".hidden.pdf"), makePdf(["x"]))
  const listing = await folderFiles(folder)
  expect(listing).toEqual({ files: ["alias.pdf (3 pages)", "book.pdf (3 pages)", "data.bin", "diagram.png", "escape.txt", "notes/summary.txt", "settings.txt"], cut: false })
  expect(subjectContext("Physics", listing)).toContain(`subject "Physics". These are the files in its folder:\n- alias.pdf (3 pages)\n- book.pdf (3 pages)\n`)
  expect(subjectContext("Physics", listing)).not.toContain(folder)

  const big = tempDir("skyra-pages-big-")
  const add = (name: string, day: number) => {
    writeFileSync(join(big, name), "")
    utimesSync(join(big, name), new Date(2026, 0, day), new Date(2026, 0, day))
  }
  mkdirSync(join(big, "a deep folder"))
  for (let i = 1; i <= listLimit + 5; i++) add(`sheet ${i}.txt`, i)
  for (let i = 1; i <= 5; i++) add(`setup ${i}.exe`, 400)
  for (let i = 1; i <= listLimit; i++) add(`a deep folder/part ${i}.txt`, 300)
  const capped = await folderFiles(big)
  expect(capped.files).toHaveLength(listLimit)
  expect(capped.files[0]).toBe("sheet 6.txt")
  expect(capped.files.at(-1)).toBe(`sheet ${listLimit + 5}.txt`)
  expect(capped.cut).toBe(true)
  expect(subjectContext("Big", capped)).toContain(`These are only the ${listLimit} newest, the folder has more. To find any other file, call find_files`)
  expect(await findFiles(big, "Part 7")).toContain("a deep folder/part 7.txt")
  expect(await findFiles(big, "sheet-3.txt")).toContain("sheet 3.txt")
  expect(await findFiles(big, "prolapse")).toEqual([])
  expect(subjectContext("Empty", { files: [], cut: false })).toContain("(none yet, the folder is empty)")
})

test("the book context asks the teacher to name the page it teaches from", () => {
  expect(subjectContext("Nursing", { files: [], cut: false })).toContain('When you teach from a page, name it in your text, like "on page 34"')
})

test("page counts are kept until the file's time or size changes", async () => {
  const pdf = join(tempDir("skyra-pages-count-"), "unit.pdf")
  const then = new Date(2026, 0, 1)
  writeFileSync(pdf, makePdf(["ONE", "TWO"]))
  utimesSync(pdf, then, then)
  expect(await pageCount(pdf)).toBe(2)
  writeFileSync(pdf, Buffer.alloc(statSync(pdf).size, 0x20))
  utimesSync(pdf, then, then)
  expect(await pageCount(pdf)).toBe(2)
  utimesSync(pdf, then, new Date(2026, 0, 2))
  expect(await pageCount(pdf)).toBe(0)
  writeFileSync(pdf, makePdf(["ONE", "TWO", "THREE"]))
  expect(await pageCount(pdf)).toBe(3)
})

test("read_pages renders a PDF's pages from the file it names", async () => {
  const reads: number[][] = []
  const pages = readPagesTool(folder, (first, last) => reads.push([first, last]))
  const one = await pages.handler({ file: "book.pdf", pages: "2" }, {})
  expect(one.isError).toBeUndefined()
  expect(one.content[0]).toEqual({ type: "text", text: "Page 2 of book.pdf." })
  expect(one.content[1].mimeType).toBe("image/png")
  expect(Buffer.from(images(one)[0], "base64").subarray(0, 4)).toEqual(Buffer.from([0x89, 0x50, 0x4e, 0x47]))
  expect(images(one)[0]).toBe(await render(book, 2))
  expect(images(await pages.handler({ file: "book.pdf", pages: "1-3" }, {}))).toHaveLength(3)
  expect(reads).toEqual([[2, 2], [1, 3]])
})

test("for a model without images read_pages gives each page's text instead", async () => {
  const reads: number[] = []
  const pages = readPagesTool(folder, first => reads.push(first))
  const one = await pages.handler({ file: "book.pdf", pages: "2-3" }, { images: false })
  expect(one.isError).toBeUndefined()
  expect(one.content).toEqual([{ type: "text", text: "Pages 2-3 of book.pdf, as text, since this model can't take page images:\n\n[page 2]\nBOOK PAGE TWO\n\n[page 3]\nBOOK PAGE THREE" }])
  expect(reads).toEqual([2])
  const scan = join(folder, "scan.pdf")
  writeFileSync(scan, makePdf([""]))
  const blank = await pages.handler({ file: "scan.pdf", pages: "1" }, { images: false })
  expect(blank.isError).toBe(true)
  expect(blank.content[0].text).toContain("no text layer")
  rmSync(scan)
})

test("read_pages returns a text file's text and an image as an image", async () => {
  expect(await read("notes/summary.txt")).toEqual({ content: [{ type: "text", text: "Kepler: T^2 = r^3" }] })
  expect(await read("diagram.png")).toEqual({ content: [{ type: "image", data: Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]).toString("base64"), mimeType: "image/png" }] })
  expect((await read("data.bin")).isError).toBe(true)
})

test("read_pages refuses bad ranges, a PDF without pages, and anything outside the folder", async () => {
  for (const pages of ["4", "0", "abc", "1-9", undefined]) {
    const result = await read("book.pdf", pages)
    expect(result.isError).toBe(true)
    expect(images(result)).toEqual([])
  }
  for (const file of ["../" + outside.split("/").at(-1) + "/grades.txt", join(outside, "grades.pdf"), "escape.txt", "missing.txt", "notes", "/etc/passwd", ".env", ".ssh/id_ed25519", "settings.txt"]) {
    const result = await read(file, "1")
    expect(result.isError).toBe(true)
    expect(JSON.stringify(result)).not.toMatch(/GRADES|SECRET/)
  }
})

test("a PDF without pages gets its page count and a call to copy, then a firm no after a couple of repeats", async () => {
  const pages = readPagesTool(folder)
  const text = async (args: object) => JSON.stringify((await pages.handler(args, {})).content)
  const first = await text({ file: "book.pdf" })
  expect(first).toContain("book.pdf is a PDF of 3 pages")
  expect(first).toContain(`{\\"file\\": \\"book.pdf\\", \\"pages\\": \\"1-2\\"}`)
  expect(await text({ file: "book.pdf", pages: " " })).toBe(first)
  expect(await text({ file: "book.pdf" })).toContain("That is 3 calls in a row")
  expect(await text({ file: "book.pdf" })).toContain("Don't call it without pages again")
  await pages.handler({ file: "book.pdf", pages: "1" }, {})
  expect(await text({ file: "book.pdf" })).toBe(first)
})

const server = startMcpServer()
afterAll(() => {
  server.stop()
  removeTempDirs()
})

test("over MCP it takes a file in the folder and pages, and a path outside goes nowhere", async () => {
  const route = server.open([readPagesTool(folder)])
  const headers = { authorization: `Bearer ${route.token}`, "content-type": "application/json", accept: "application/json, text/event-stream" }
  const call = async (method: string, params: object) => (await (await fetch(server.url, { method: "POST", headers, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) })).json()).result
  const [listed] = (await call("tools/list", {})).tools
  expect(listed.name).toBe("read_pages")
  expect(Object.keys(listed.inputSchema.properties)).toEqual(["file", "pages"])
  const result = await call("tools/call", { name: "read_pages", arguments: { file: "book.pdf", pages: "1", path: join(outside, "grades.pdf") } })
  expect(images(result)).toEqual([await render(book, 1)])
  const escaped = await call("tools/call", { name: "read_pages", arguments: { file: join(outside, "grades.pdf"), pages: "1" } })
  expect(images(escaped)).toEqual([])
  expect(escaped.isError).toBe(true)
})
