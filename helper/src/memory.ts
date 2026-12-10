import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs"
import { dirname } from "node:path"

export const notesLimit = 1500

export function readNotes(path: string | null) {
  if (!path) return ""
  try {
    return readFileSync(path, "utf8").trim()
  } catch {
    return ""
  }
}

export function writeNotes(path: string, notes: string) {
  const text = notes.trim()
  if (text.length > notesLimit)
    return `These notes are ${text.length} characters, the limit is ${notesLimit}. Drop what matters least and call remember again.`
  const temp = `${path}.${process.pid}.tmp`
  try {
    if (!existsSync(dirname(path))) mkdirSync(dirname(path))
    writeFileSync(temp, text + "\n")
    renameSync(temp, path)
    return null
  } catch (error) {
    return `The notes could not be saved (${(error as Error).message}). Carry on without them.`
  }
}
