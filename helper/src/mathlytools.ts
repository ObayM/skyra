import { tool, z } from "../vendor/agent.js"
import { slidesFrom, type Mathly, type Problem } from "./mathly.ts"
import type { Bound } from "./wire.ts"
import { mathlyContext, type Field } from "./teacher.ts"
import { refuse } from "./tools.ts"

type Ears = { log: (...parts: unknown[]) => void; trouble: (error: unknown) => Problem }

const fields: Record<string, Field> = { math: "maths", physics: "physics", chemistry: "chemistry" }

const refusals = {
  signed_out: "The learner is signed out of Mathly, so it can't be read now. Teach without it.",
  denied: "This Mathly account can't read lessons here. Teach without it.",
  offline: "Skyra could not reach Mathly just now. Teach without it, or try again in a while.",
  unknown: "Mathly could not answer that just now. Teach without it.",
}

export const boundField = (bound: Bound | null | undefined) => fields[bound?.subject ?? ""] ?? null

export async function boundLesson(mathly: Mathly, bound: Bound, { log, trouble }: Ears) {
  const [material, following] = await Promise.all([mathly.material(bound).catch(error => (trouble(error), null)), mathly.following(bound).catch(() => null)])
  log("material", bound.kind, material?.length ?? "failed", "next", following?.title ?? "none")
  return { loaded: material !== null, following, context: mathlyContext(bound, material, following) }
}

export function mathlyTools(mathly: Mathly, { log, trouble }: Ears) {
  const reached = async (name: string, args: object) => {
    log(name, JSON.stringify(args).slice(0, 200))
    try {
      const { text, isError } = await mathly.call(name, args)
      return isError ? refuse(text) : { content: [{ type: "text" as const, text }] }
    } catch (error) {
      return refuse(refusals[trouble(error)])
    }
  }
  const find = tool(
    "find_mathly",
    "Search Mathly's lessons by topic, or list its courses, or list one course's units and lessons in order. Give query to search, course to list that course, or neither to list every course.",
    {
      query: z.string().optional().describe("A few words to search lesson titles, summaries, units and courses for"),
      course: z.string().optional().describe("A course id or name from the list of courses"),
    },
    async ({ query, course }) => (query?.trim() ? reached("find_lessons", { query: query.trim(), limit: 10 }) : reached("browse_catalog", course?.trim() ? { course: course.trim() } : {})),
  )
  const read = tool(
    "read_mathly",
    "Read a Mathly lesson as Limn source, with an outline of its slides. A long lesson comes back as the outline only, then ask for the slides you need.",
    {
      key: z.string().describe("The lesson's key, from find_mathly or the list in your instructions"),
      slides: z.string().optional().describe('Only these slides: ids separated by commas, or outline numbers like "3-6"'),
    },
    async ({ key, slides }) => {
      const picked = slidesFrom(slides)
      return reached("get_lesson", { key, ...(picked ? { slides: picked } : {}) })
    },
  )
  return [find, read]
}
