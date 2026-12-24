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

export const tooLong = (notes: string) =>
  notes.trim().length > notesLimit ? `These notes are ${notes.trim().length} characters, the limit is ${notesLimit}. Drop what matters least and call remember again.` : null

export function writeNotes(path: string, notes: string) {
  const problem = tooLong(notes)
  if (problem) return problem
  const temp = `${path}.${process.pid}.tmp`
  try {
    if (!existsSync(dirname(path))) mkdirSync(dirname(path))
    writeFileSync(temp, notes.trim() + "\n")
    renameSync(temp, path)
    return null
  } catch (error) {
    return `The notes could not be saved (${(error as Error).message}). Carry on without them.`
  }
}
