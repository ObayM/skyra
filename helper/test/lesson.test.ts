import { expect, test } from "bun:test"
import { courseLessons, courseOpening, firstLanguage, languageOf, lessonAfter, mathNotation, sameLessons, subjectNotation } from "../../app/lesson.mjs"

test("a set teaching language wins over the message", () => {
  expect(languageOf("ar", "How do I differentiate sin x?", "en")).toBe("ar")
  expect(languageOf("en", "اشرح لي الاشتقاق", "ar")).toBe("en")
})

test("follow me takes the script of the first message", () => {
  expect(languageOf("follow", "How do I differentiate sin x?", "ar")).toBe("en")
  expect(languageOf("follow", "اشرح لي مشتقة $\\sin x$ و $\\cos x$", "en")).toBe("ar")
  expect(languageOf("follow", "ازيك", "en")).toBe("ar")
})

test("a file's path or name doesn't pick the language", () => {
  expect(languageOf("follow", '"C:\\Users\\a\\Downloads\\Abnormal-Labor-and-Induction-Explained (1).pdf"\nيلا هنذاكر دي', "en")).toBe("ar")
  expect(languageOf("follow", "Arterial Blood Gases Interpretation.pdf دا", "en")).toBe("ar")
  expect(languageOf("follow", '"C:\\كتب\\فيزياء.pdf" explain this', "ar")).toBe("en")
  expect(languageOf("follow", "Explain chapter 1 of chem.pdf", "ar")).toBe("en")
})

test("an Arabic sentence full of English terms is Arabic, a question about an Arabic word is not", () => {
  expect(languageOf("follow", "هنذاكر محاضرة hifh risk pregnancy", "en")).toBe("ar")
  expect(languageOf("follow", "هنذاكر chest tube من ملف ال critical care 2", "en")).toBe("ar")
  expect(languageOf("follow", "What does كتاب mean?", "ar")).toBe("en")
  expect(languageOf("follow", "translate كتاب", "ar")).toBe("en")
})

test("a message with no letters falls back to the interface language", () => {
  expect(languageOf("follow", "$2 + 2$", "ar")).toBe("ar")
  expect(languageOf("follow", "12 + 3 = ?", "en")).toBe("en")
  expect(languageOf("follow", "", "ar")).toBe("ar")
})

test("old chats get the language of their first learner message", () => {
  expect(firstLanguage([{ role: "agent", text: "Hello" }, { role: "learner", text: "يب اشرح" }, { role: "learner", text: "explain" }])).toBe("ar")
  expect(firstLanguage([{ role: "check", text: "" }, { role: "learner", text: "why does soap clean grease" }])).toBe("en")
  expect(firstLanguage([{ role: "agent", text: "مرحبا" }])).toBe("")
})

test("arabic lessons use book letters only in maths subjects and free study", () => {
  expect(mathNotation("ar", null)).toBe("ar")
  expect(mathNotation("ar", { name: "Solid geometry" })).toBe("ar")
  expect(mathNotation("ar", { name: "chem" })).toBe("latin")
  expect(mathNotation("ar", { name: "الكيمياء" })).toBe("latin")
  expect(mathNotation("ar", { name: "Physics 2" })).toBe("latin")
  expect(mathNotation("ar", { name: "Nursing - Areas" })).toBe("latin")
  expect(mathNotation("ar", { name: "الرياضيات البحتة" })).toBe("ar")
  expect(mathNotation("en", { name: "Solid geometry" })).toBe("latin")
  expect(mathNotation("", null)).toBe("latin")
})

test("a subject's own notation choice wins over its name", () => {
  expect(subjectNotation({ name: "Chemistry", notation: "book" })).toBe("book")
  expect(mathNotation("ar", { name: "Calculus", notation: "latin" })).toBe("latin")
  expect(subjectNotation({ name: "Calculus" })).toBe("book")
})

test("a course's lessons only count as changed when something in them did", () => {
  const course = (title: string) => courseLessons({ lessons: [{ key: "a", title, unit: null, summary: null, practice: false }] })
  expect(course("A")).toEqual([{ id: "a", title: "A", unit: "", summary: "", practice: false }])
  expect(sameLessons([{ unit: "", title: "A", summary: "", practice: false, id: "a" }], course("A"))).toBe(true)
  expect(sameLessons(course("A"), course("B"))).toBe(false)
  expect(sameLessons([{ id: "a", title: "A", unit: "", summary: "" }], course("A"))).toBe(false)
  expect(sameLessons(undefined, course("A"))).toBe(false)
})

test("a course lesson says what was finished on the site", () => {
  const lessons = [{ id: "a", title: "Ohm" }, { id: "b", title: "Power" }, { id: "c", title: "Cells" }]
  const subject = { mathly: { title: "Circuits" }, lessons }
  expect(courseOpening(lessons[0], subject)).toBe('<course_start>The learner opened the lesson "Ohm" of the course "Circuits" to learn now.</course_start>')
  const finished = { a: { at: "2026-10-14T12:00:00.000Z", missed: 6 }, b: { at: "2026-10-15T12:00:00.000Z", missed: 0 } }
  expect(courseOpening(lessons[0], { ...subject, finished })).toContain('on 2026-10-14, with 6 questions still wrong, so find what is shaky and work on that, not the whole lesson. Also finished on the site: "Power".')
  expect(courseOpening(lessons[2], { ...subject, finished })).toEndWith('Also finished on the site: "Ohm", "Power".</course_start>')
})

test("the next lesson skips what was finished on the site, and a card opens the lesson it names", () => {
  const lessons = ["a", "b", "c", "d"].map(id => ({ id, title: id.toUpperCase() }))
  const course = { lessons, finished: { b: { at: "2026-10-14", missed: 0 } }, mathly: { course: "c" } }
  const books = { lessons }
  expect(lessonAfter(course, "a")!.id).toBe("c")
  expect(lessonAfter(course, "a", { title: "C", key: "c" })!.id).toBe("c")
  expect(lessonAfter(course, "c", { title: "A" })!.id).toBe("a")
  expect(lessonAfter(course, "c", { title: "Fractions again" })).toBeNull()
  expect(lessonAfter(books, "a", { title: "On to the next" })!.id).toBe("b")
  expect(lessonAfter(books, "d", { title: "Anything" })).toBeNull()
  expect(lessonAfter({}, "a", { title: "Anything" })).toBeNull()
})

test("a course's notation follows its field, not its name", () => {
  expect(subjectNotation({ name: "الأساسيات", mathly: { subject: "math" } })).toBe("book")
  expect(subjectNotation({ name: "الجبر", mathly: { subject: "chemistry" } })).toBe("latin")
})
