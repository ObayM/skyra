import { afterAll, expect, test } from "bun:test"
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { cropFigureTool, figuresDir, parseBox, sceneHeight } from "../src/providers/figure.ts"
import { compileScene } from "../src/scene.ts"
import { removeTempDirs, tempDir } from "./fakes/kit.ts"

const folder = tempDir("skyra-figure-book-")
const outside = tempDir("skyra-figure-outside-")
const data = tempDir("skyra-figure-data-")
const bin = tempDir("skyra-figure-bin-")
const calls = join(bin, "calls.log")
writeFileSync(join(folder, "book.pdf"), "%PDF")
writeFileSync(join(folder, "broken.pdf"), "%PDF")
writeFileSync(join(folder, "photo.jpg"), "jpg")
writeFileSync(join(folder, "notes.txt"), "text")
mkdirSync(join(folder, ".private"))
writeFileSync(join(folder, ".private/scan.png"), "png")
writeFileSync(join(outside, "other.pdf"), "%PDF")
writeFileSync(join(bin, "skyra-figure"), `#!/bin/sh\nFAKE_FIGURE_LOG="${calls}" exec "${process.execPath}" "${join(import.meta.dir, "fakes/figure.ts")}" "$@"\n`)
chmodSync(join(bin, "skyra-figure"), 0o755)
process.env.SKYRA_DATA = data
process.env.SKYRA_FIGURE = join(bin, "skyra-figure")

afterAll(removeTempDirs)

const crop = (args: object) => cropFigureTool(folder).handler(args, {}) as Promise<any>
const lastCall = () => JSON.parse(readFileSync(calls, "utf8").trim().split("\n").at(-1)!)
const textOf = (result: any) => result.content.find((c: any) => c.type === "text").text
const imageOf = (result: any) => Buffer.from(result.content.find((c: any) => c.type === "image").data, "base64").toString()

test("a page comes back whole with a grid in page fractions", async () => {
  const result = await crop({ file: "book.pdf", page: 3 })
  expect(result.isError).toBeUndefined()
  expect(lastCall()).toEqual(["--view", expect.any(String), "--page", "3", "--grid", "page", join(folder, "book.pdf")])
  expect(textOf(result)).toStartWith("Page 3 of book.pdf with a grid in page fractions")
  expect(imageOf(result)).toBe("grid page ")
})

test("a box saves the clean crop and returns the lines for the scene", async () => {
  const result = await crop({ file: "book.pdf", page: 4, box: [0.6, 0.455, 0.8, 0.62] })
  expect(lastCall()).toContain("0.6,0.455,0.8,0.62")
  expect(imageOf(result)).toBe("grid scene 0.6,0.455,0.8,0.62")
  const name = /src: "\/figures\/([0-9a-f]{16}\.png)"/.exec(textOf(result))![1]
  expect(readFileSync(join(figuresDir(), name), "utf8")).toBe("clean 0.6,0.455,0.8,0.62")
  expect(textOf(result)).toContain(`x: [0, 10]\ny: [0, 11.67]\naspect: equal\naxes: false\nimage fig = (0, 0) { w: 10, h: 11.67, src: "/figures/${name}", alt: "..." }`)
  const again = await crop({ file: "book.pdf", page: 4, box: [0.6, 0.455, 0.8, 0.62] })
  expect(textOf(again)).toContain(name)
})

test("plain images crop without a page", async () => {
  await crop({ file: "photo.jpg", box: [0, 0, 0.5, 0.5] })
  expect(lastCall()).not.toContain("--page")
})

test("crop_figure keeps to the subject folder and asks for what it needs", async () => {
  for (const file of [join(outside, "other.pdf"), "../" + outside.split("/").at(-1) + "/other.pdf", ".private/scan.png", "missing.pdf"])
    expect(textOf(await crop({ file, page: 1 }))).toStartWith("There is no file")
  expect(textOf(await crop({ file: "notes.txt" }))).toContain("works on PDFs and PNG or JPEG images")
  expect(textOf(await crop({ file: "book.pdf" }))).toBe("Give the page the figure is on.")
  expect(textOf(await crop({ file: "broken.pdf", page: 1 }))).toBe("Skyra could not cut that figure (the PDF could not be opened).")
})

test("a box is four page fractions", () => {
  expect(parseBox([0.1, 0.2, 0.5, 0.6])).toEqual({ left: 0.1, top: 0.2, right: 0.5, bottom: 0.6 })
  expect(parseBox([120, 80, 400, 300])).toContain("not pixels")
  expect(parseBox([0.5, 0.2, 0.1, 0.6])).toContain("Right is more than left")
  expect(parseBox([0.1, 0.2, 0.11, 0.6])).toContain("at least 0.03")
  expect(parseBox([0.1, 0.2, 0.5])).toStartWith("Give box as")
  expect(parseBox("0.1,0.2,0.5,0.6")).toStartWith("Give box as")
  expect(sceneHeight(1371, 1600)).toBe(11.67)
  expect(sceneHeight(1600, 800)).toBe(5)
})

const figureScene = (src: string) => `scene plane {
  x: [0, 10]
  y: [0, 11.67]
  aspect: equal
  axes: false
  image fig = (0, 0) { w: 10, h: 11.67, src: "${src}", alt: "Fetal circulation" }
  rect heart = (5.8, 7.2) { w: 2.4, h: 2 }
  callout at (3, 9.5) = "Foramen ovale" { to: (6.4, 8.4) }
}`

test("scenes take a saved figure and nothing else from a path", async () => {
  const name = /src: "\/figures\/([^"]+)"/.exec(textOf(await crop({ file: "book.pdf", page: 4, box: [0.6, 0.455, 0.8, 0.62] })))![1]
  const shown: any = await compileScene(figureScene(`/figures/${name}`))
  expect(shown.scene.objects.find((o: any) => o.type === "image").src).toBe(`/${name}`)
  for (const src of ["/figures/0000000000000000.png", "/etc/passwd", "/figures/../api.json", "https://example.com/a.png", "/api.json"]) {
    const refused: any = await compileScene(figureScene(src))
    expect(refused.error ?? "").toContain("crop_figure did not give")
  }
  expect(existsSync(join(data, "figures", name))).toBe(true)
})
