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
      const listed = await courses.list()
      const course = listed.find(known => known.id === id)
      const subject = holding(id)
      const lessons = course && courseLessons(course)
      if (subject && lessons && !sameLessons(subject.lessons as object[] | undefined, lessons)) store.changeSubject(subject.id, { lessons })
      return listed
    },
  }
}
