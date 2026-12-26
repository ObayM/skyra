import type { Bound } from "./wire.ts"

export type { Bound }
export type Problem = "offline" | "unknown"
export type CourseLesson = { key: string; title: string | null; summary: string | null; unit: string | null; practice: boolean }
export type Course = { id: string; name: string; summary: string | null; lang: string; subject: string; lessons: CourseLesson[] }
export type Shelf = { read(): string | null; write(text: string): void }

const freshFor = 600_000

export class CourseError extends Error {
  constructor(
    readonly problem: Problem,
    message: string,
  ) {
    super(message)
  }
}

export const troubleOf = (error: unknown): Problem => (error as CourseError)?.problem ?? "unknown"

export class Courses {
  private listed = 0
  private known: Course[] | null = null
  private read = new Map<string, { at: number; text: string }>()

  constructor(
    readonly origin: string,
    private shelf: Shelf,
  ) {}

  saved(): Course[] | null {
    try {
      return (this.known ??= JSON.parse(this.shelf.read() ?? "null"))
    } catch {
      return null
    }
  }

  async list(): Promise<Course[]> {
    if (this.known && Date.now() - this.listed < freshFor) return this.known
    const { courses } = await (await this.ask("courses")).json()
    if (!Array.isArray(courses)) throw new CourseError("unknown", "the course list came back in another shape")
    this.listed = Date.now()
    this.known = courses
    try {
      this.shelf.write(JSON.stringify(courses))
    } catch {}
    return courses
  }

  async lesson(key: string, slides = ""): Promise<string> {
    const path = `lessons/${encodeURIComponent(key)}${slides ? `?slides=${encodeURIComponent(slides)}` : ""}`
    const kept = this.read.get(path)
    if (kept && Date.now() - kept.at < freshFor) return kept.text
    const text = await this.ask(path).then(response => response.text()).catch(error => {
      if (kept && troubleOf(error) === "offline") return kept.text
      throw error
    })
    this.read.set(path, { at: Date.now(), text })
    return text
  }

  async course({ course: id }: Bound): Promise<Course | null> {
    const listed = this.list()
    listed.catch(() => {})
    const known = this.saved()?.find(course => course.id === id)
    return known ?? (await listed).find(course => course.id === id) ?? null
  }

  private async ask(path: string) {
    const url = `${this.origin}/api/library/${path}`
    const response = await fetch(url, { signal: AbortSignal.timeout(10_000) }).catch(error => {
      throw new CourseError("offline", `${url}: ${(error as Error).message}`)
    })
    if (!response.ok) throw new CourseError("unknown", response.status === 404 ? await response.text() : `${url} answered ${response.status}`)
    return response
  }
}

export function followingIn(course: Course | null, bound: Bound): Bound | null {
  if (!course || bound.kind === "course") return null
  const lessons = course.lessons
  const base = { course: course.id, courseTitle: course.name, subject: course.subject }
  if (bound.kind === "unit") {
    const next = lessons[lessons.findLastIndex(({ unit }) => unit === bound.unit) + 1]
    return next?.unit && lessons.some(({ unit }) => unit === bound.unit) ? { kind: "unit", unit: next.unit, title: next.unit, ...base } : null
  }
  const at = lessons.findIndex(({ key }) => key === bound.key)
  const next = at < 0 ? undefined : lessons.slice(at + 1).find(({ key }) => !bound.done?.includes(key))
  return next ? { kind: "lesson", key: next.key, title: next.title ?? next.key, ...base } : null
}

export function outline({ lessons }: Course) {
  return lessons
    .flatMap(({ key, title, summary, unit }, at) => [
      ...(unit && unit !== lessons[at - 1]?.unit ? [`${at ? "\n" : ""}${unit}`] : []),
      `- ${key}: ${title ?? key}${summary ? `. ${summary}` : ""}`,
    ])
    .join("\n")
}

export function boundFrom(value: unknown): Bound | null {
  try {
    const bound = typeof value === "string" ? JSON.parse(value) : value
    if (typeof bound?.title !== "string") return null
    if (bound.kind === "lesson" && typeof bound.key === "string") return bound
    if (bound.kind === "course" && typeof bound.course === "string") return bound
    if (bound.kind === "unit" && typeof bound.course === "string" && typeof bound.unit === "string") return bound
    return null
  } catch {
    return null
  }
}
