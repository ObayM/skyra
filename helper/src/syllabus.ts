import { existsSync } from "node:fs"
import { join } from "node:path"
import { tool, z } from "../vendor/agent.js"
import { fileList } from "./teacher.ts"
import type { Listing } from "./providers/pages.ts"

export type Lesson = { title: string; unit: string; file: string; from: number; to: number }

export const syllabusRule = `You split a learner's folder of books into lessons for a learning app. The app lists the lessons in order, and the learner starts each one with a single press.

Skim cheaply. Go by the file names and page counts first, then read the first pages of each book (its contents page or its first headings), and a few pages further in only where you need to see where a topic starts. Never read a whole book. Skip files that aren't lessons, like grade sheets, answer keys and exam guides with no teaching.

Make lessons of 20 to 40 minutes each, in the books' order. Give each one a short title in the books' language that names what it teaches, never only "part 2" or "continued" (look at the lesson's first page when the contents don't say), its file as listed, the page it starts on and the page it ends on, and the unit or chapter it belongs to in the books' language, or "" when there is none. Then call set_syllabus once with the whole list. If no file teaches anything, call it with an empty list.`

export const syllabusPrompt = (folder: string, listing: Listing) => `The folder is ${folder}, and these are the files in it:
${fileList(listing)}

Read a file with the Read tool and its full path. For a PDF add the pages parameter (pages: "1" or "1-3") and trust the page image over the text layer, the text layer can be scrambled.`

const refuse = (text: string) => ({ content: [{ type: "text" as const, text }], isError: true })

export function syllabusTool(folder: string, keep: (lessons: Lesson[]) => void) {
  return tool(
    "set_syllabus",
    "Save the folder's lessons in order. Call it once with the whole list.",
    {
      lessons: z.array(
        z.object({
          title: z.string().describe("A few words in the books' language, in plain text with no $...$"),
          unit: z.string().describe(`The unit or chapter it belongs to, in the books' language, or ""`),
          file: z.string().describe("The file's path as listed, relative to the folder"),
          from: z.number().int().positive().describe("The page it starts on, counting the file's pages from 1"),
          to: z.number().int().positive().describe("The page it ends on"),
        }),
      ),
    },
    async ({ lessons }) => {
      const missing = lessons.find(lesson => !existsSync(join(folder, lesson.file)))
      if (missing) return refuse(`There is no ${missing.file} in the folder. Give each file's path as listed.`)
      keep(lessons)
      return { content: [{ type: "text" as const, text: "Saved. You are done." }] }
    },
  )
}
