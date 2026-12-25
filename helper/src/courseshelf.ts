import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs"
import { dirname } from "node:path"
import type { Shelf } from "./courses.ts"

export const coursesOrigin = (env = process.env) => (env.SKYRA_COURSES || "https://en.skyra.obayy.dev").replace(/\/+$/, "")

export const shelfAt = (file: string): Shelf => ({
  read() {
    try {
      return readFileSync(file, "utf8")
    } catch {
      return null
    }
  },
  write(text) {
    mkdirSync(dirname(file), { recursive: true })
    const temp = `${file}.${process.pid}.tmp`
    writeFileSync(temp, text)
    renameSync(temp, file)
  },
})
