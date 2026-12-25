import type { Course } from "../../src/courses.ts"

export const slopeSource = `lesson "Slope" {
  summary: "How steep a line is."
  unit: "Graphs"

  slide "Rise over run" {
    id: "rise"
    > The slope of a line is how much it rises for each step to the right.
    scene plane {
      x: [-1, 5]
      y: [-1, 5]
      param m = 1 { range: [-2, 2], step: 0.5 }
      slider m
      curve line = m * x
    }
  }
}`

const lesson = (key: string, title: string, unit: string, summary: string | null = null) => ({ key, title, summary, unit, practice: false })

export const algebra: Course = {
  id: "c-alg",
  name: "Algebra basics",
  summary: "Equations and graphs.",
  lang: "en",
  subject: "math",
  lessons: [
    lesson("lin-1", "Balancing an equation", "Linear equations", "Do the same to both sides."),
    lesson("lin-2", "Two-step equations", "Linear equations"),
    lesson("slope-1", "Slope", "Graphs", "How steep a line is."),
  ],
}

export function startFakeLibrary(options: { broken?: boolean } = {}) {
  const asked: string[] = []
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    fetch(request) {
      const { pathname, search } = new URL(request.url)
      asked.push(pathname.replace("/api/library/", "") + search)
      if (options.broken) return new Response("", { status: 502 })
      if (pathname === "/api/library/courses") return Response.json({ courses: [algebra] })
      const key = pathname.replace("/api/library/lessons/", "")
      const found = algebra.lessons.find(known => known.key === key)
      if (!found) return new Response(`No published lesson with key "${key}"`, { status: 404 })
      return new Response(`# ${found.title}\nkey: ${key}\n\n## Source\n\`\`\`limn\n${slopeSource}\n\`\`\`\n\n## Kit\n\n### ${found.title}\n\nSecond way: Climb the stairs.`)
    },
  })
  return { origin: `http://127.0.0.1:${server.port}`, asked, options, stop: () => void server.stop(true) }
}
