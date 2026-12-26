import { Courses, type Course, type Shelf } from "../../../helper/src/courses.ts"
import { courseLessons, sameLessons } from "../../../app/lesson.mjs"
import type { Store } from "../data/store"

export type { Course }
export type Library = ReturnType<typeof openLibrary>
type Options = { store: Store; shelf: Shelf; origin: string }

export function openLibrary({ store, shelf, origin }: Options) {
  const courses = new Courses(origin, shelf)
  const holding = (id: string) => store.subjects().find(({ mathly }) => (mathly as { course?: string } | undefined)?.course === id)

  return {
    courses,
    holding,
    add(course: Course) {
      const { id, name, subject } = course
      return holding(id)?.id ?? store.addSubject({ name, mathly: { course: id, title: name, subject }, lessons: courseLessons(course) })
    },
    async refresh(id: string) {
      const course = (await courses.list()).find(known => known.id === id)
      const subject = holding(id)
      if (!course || !subject) return
      const lessons = courseLessons(course)
      if (!sameLessons(subject.lessons as object[] | undefined, lessons)) store.changeSubject(subject.id, { lessons })
    },
  }
}
