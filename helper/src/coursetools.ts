import { tool, z } from "../vendor/agent.js"
import { followingIn, outline, troubleOf, type Bound, type Courses } from "./courses.ts"
import { examCourse } from "./exam.ts"
import { courseContext, type Field } from "./teacher.ts"
import { refuse } from "./tools.ts"

type Log = (...parts: unknown[]) => void

const fields: Record<string, Field> = { math: "maths", physics: "physics", chemistry: "chemistry" }

export const boundField = (bound: Bound | null | undefined) => fields[bound?.subject ?? ""] ?? null

export async function boundLesson(courses: Courses, bound: Bound, log: Log, exam = false) {
  const failed = (error: unknown) => (log("failed", troubleOf(error), (error as Error)?.message), null)
  const [course, material] = await Promise.all([courses.course(bound).catch(failed), bound.kind === "lesson" ? courses.lesson(bound.key!).catch(failed) : null])
  const following = followingIn(course, bound)
  log("lesson", bound.kind, material?.length ?? "none", "lessons", course?.lessons.length ?? "none", "next", following?.title ?? "none")
  return { loaded: !!course && (bound.kind !== "lesson" || material !== null), following, context: exam ? examCourse(bound.title, course && outline(course)) : courseContext(bound, material, course && outline(course), following) }
}

export const readLesson = (courses: Courses, log: Log) =>
  tool(
    "read_lesson",
    "Read a lesson of the learner's course as Limn source, with an outline of its slides and its kit when it has one. A long lesson comes back as the outline only, then ask for the slides you need.",
    {
      key: z.string().describe("The lesson's key, from the course's lessons in your instructions"),
      slides: z.string().optional().describe('Only these slides: ids separated by commas, or outline numbers like "3-6"'),
    },
    async ({ key, slides }) => {
      log("read_lesson", key, slides ?? "")
      try {
        return { content: [{ type: "text" as const, text: await courses.lesson(key.trim(), slides?.replace(/\s+/g, "")) }] }
      } catch (error) {
        log("failed", troubleOf(error), (error as Error)?.message)
        return refuse(troubleOf(error) === "offline" ? "Skyra can't reach that lesson right now. Teach without it, or try again in a while." : `${(error as Error).message}. Teach without it.`)
      }
    },
  )
