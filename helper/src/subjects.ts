import { mkdirSync, readFileSync, statSync } from "node:fs"
import { join } from "node:path"

export type Place = { cwd: string; memory: string; folder?: string; name?: string; field?: string }

const filled = (value: unknown) => (typeof value === "string" && value ? value : undefined)

function isFolder(path: string) {
  try {
    return statSync(path).isDirectory()
  } catch {
    return false
  }
}

function subjectsIn(dir: string): any[] {
  try {
    const { subjects } = JSON.parse(readFileSync(join(dir, "subjects.json"), "utf8"))
    return Array.isArray(subjects) ? subjects.filter(subject => filled(subject?.id) && filled(subject.folder) && isFolder(subject.folder)) : []
  } catch {
    return []
  }
}

export const subjectIds = (dir: string): string[] => subjectsIn(dir).map(subject => subject.id)

function freePlace(dir: string): Place {
  const cwd = join(dir, "free")
  mkdirSync(cwd, { recursive: true })
  return { cwd, memory: join(dir, "memory.md") }
}

export function placeOf(dir: string, id: string): Place | null {
  if (!id) return freePlace(dir)
  const subject = subjectsIn(dir).find(subject => subject.id === id)
  if (!subject) return null
  const { folder, name, field } = subject
  return { cwd: folder, folder, name: filled(name), field: filled(field), memory: join(folder, ".skyra/memory.md") }
}
