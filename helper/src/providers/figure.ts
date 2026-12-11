import { createHash } from "node:crypto"
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { extname, join, relative, resolve } from "node:path"
import { tool, z } from "../../vendor/agent.js"
import { apiData } from "./api.ts"
import { canRead, isPdf } from "./pages.ts"

const croppable = [".pdf", ".png", ".jpg", ".jpeg"]
const smallestSide = 0.03

const refuse = (text: string) => ({ content: [{ type: "text" as const, text }], isError: true })

export const figuresDir = () => join(apiData(), "figures")

const figureTool = () => process.env.SKYRA_FIGURE || "skyra-figure"

export function parseBox(box: unknown) {
  const shape = "Give box as [left, top, right, bottom], fractions of the page from 0 to 1, read off the grid."
  if (!Array.isArray(box) || box.length !== 4 || !box.every(n => typeof n === "number" && Number.isFinite(n))) return shape
  const [left, top, right, bottom] = box as number[]
  if ([left, top, right, bottom].some(n => n < 0 || n > 1)) return `${shape} Every number is between 0 and 1, not pixels.`
  if (right - left < smallestSide || bottom - top < smallestSide) return `${shape} Right is more than left and bottom more than top, and the box is at least ${smallestSide} across.`
  return { left, top, right, bottom }
}

export const sceneHeight = (width: number, height: number) => Math.round((1000 * height) / width) / 100

export const figureLines = (name: string, height: number) =>
  ["x: [0, 10]", `y: [0, ${height}]`, "aspect: equal", "axes: false", `image fig = (0, 0) { w: 10, h: ${height}, src: "/figures/${name}", alt: "..." }`].join("\n")

async function cut(args: string[]) {
  try {
    const proc = Bun.spawn([figureTool(), ...args], { stdin: "ignore", stdout: "pipe", stderr: "pipe", timeout: 30_000, windowsHide: true })
    const [text, error, code] = await Promise.all([new Response(proc.stdout).text(), new Response(proc.stderr).text(), proc.exited])
    return code === 0 ? { text } : { error: error.trim() || `the figure tool exited with ${code}` }
  } catch (error) {
    return { error: String(error) }
  }
}

const png = (path: string) => ({ type: "image" as const, data: readFileSync(path).toString("base64"), mimeType: "image/png" })

function keep(clean: string) {
  const bytes = readFileSync(clean)
  const name = `${createHash("sha256").update(bytes).digest("hex").slice(0, 16)}.png`
  mkdirSync(figuresDir(), { recursive: true })
  const path = join(figuresDir(), name)
  if (!existsSync(path)) writeFileSync(path, bytes)
  return name
}

export function cropFigureTool(folder: string) {
  return tool(
    "crop_figure",
    "Cut a figure out of a page of the learner's book, to show it in a scene. Call it with a file and page and no box: you get the page with a grid in page fractions. Then call it again with the box around the figure: Skyra saves the clean figure and you get it with a grid in scene units, plus the lines to paste into scene plane { ... }. The learner never sees the grids.",
    {
      file: z.string().describe("The PDF or image's path in the subject folder, as listed"),
      page: z.number().int().positive().optional().describe("For a PDF: the page the figure is on, counting from 1"),
      box: z.array(z.number()).optional().describe("[left, top, right, bottom] around the figure, as page fractions read off the page grid, with a little room around it"),
    },
    async ({ file, page, box }) => {
      const path = resolve(folder, file)
      if (!canRead(folder, path)) return refuse(`There is no file "${file}" in the subject folder.`)
      const name = relative(folder, path)
      if (!croppable.includes(extname(path).toLowerCase())) return refuse(`crop_figure works on PDFs and PNG or JPEG images, and ${name} is none of these.`)
      if (isPdf(path) && !page) return refuse("Give the page the figure is on.")
      const crop = box === undefined ? null : parseBox(box)
      if (typeof crop === "string") return refuse(crop)
      const work = mkdtempSync(join(tmpdir(), "skyra-figure-"))
      try {
        const view = join(work, "view.png")
        const clean = join(work, "clean.png")
        const args = ["--view", view, ...(isPdf(path) ? ["--page", String(page)] : []), ...(crop ? ["--grid", "scene", "--box", `${crop.left},${crop.top},${crop.right},${crop.bottom}`, "--save", clean] : ["--grid", "page"]), path]
        const done = await cut(args)
        if ("error" in done) return refuse(`Skyra could not cut that figure (${done.error}).`)
        const where = isPdf(path) ? `Page ${page} of ${name}` : name
        if (!crop)
          return {
            content: [
              { type: "text" as const, text: `${where} with a grid in page fractions: 0 is the left and top edge, 1 the right and bottom. Call crop_figure again with box [left, top, right, bottom] around the figure you want.` },
              png(view),
            ],
          }
        const [width, height] = done.text.trim().split(/\s+/).map(Number)
        const h = sceneHeight(width, height)
        const saved = keep(clean)
        return {
          content: [
            { type: "text" as const, text: `Saved the figure from ${where}. Its grid is in scene units: x runs 0 to 10 from left to right, y runs 0 at the bottom to ${h} at the top. Put these lines in scene plane { ... }, write alt yourself, then place labels, callouts and marks at the grid's coordinates. Keep every label's words inside x 0 to 10, on the figure; a callout's words run away from its to: point:\n${figureLines(saved, h)}` },
            png(view),
          ],
        }
      } finally {
        rmSync(work, { recursive: true, force: true })
      }
    },
  )
}
