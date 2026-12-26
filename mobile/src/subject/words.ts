import { form } from "../plural"
import { useLook } from "../theme"

const en = {
  recent: "Recent lessons",
  subjects: "Subjects",
  other: "Other chats",
  startLesson: "Start lesson",
  startCourse: "Start course",
  part: (done: number, total: number) => `${done} of ${total}`,
  of: (lit: number, total: number) => `${lit} of ${total} ★`,
  done: (done: number, total: number) => `${done} of ${total} lessons done`,
  both: (first: string, second: string) => `${first}, ${second}`,
  pages: (from: number, to: number) => `Pages ${from} to ${to}`,
  noLessons: "No lessons here yet. Start one below.",
  add: "Add a course",
  courses: "Courses",
  pick: "Pick one and your agent teaches it, lesson by lesson. Each star is a lesson.",
  empty: "No courses yet",
  fields: { math: "Maths", physics: "Physics", chemistry: "Chemistry" } as Record<string, string>,
  problems: {
    offline: "Skyra cannot load the courses. Check your connection and try again.",
    unknown: "The courses did not load. Try again in a moment.",
  } as Record<string, string>,
}

const ar: typeof en = {
  recent: "الدروس الأخيرة",
  subjects: "المواد",
  other: "محادثات أخرى",
  startLesson: "بدء الدرس",
  startCourse: "بدء المقرر",
  part: (done, total) => `${done} من ${total}`,
  of: (lit, total) => `${lit} من ${total} ★`,
  done: (done, total) => `أُنجز ${done} من ${total} من الدروس`,
  both: (first, second) => `${first}، ${second}`,
  pages: (from, to) => `الصفحات من ${from} إلى ${to}`,
  noLessons: "لا توجد دروس هنا بعد. ابدأ درسًا من الأسفل.",
  add: "إضافة مقرر",
  courses: "المقررات",
  pick: "اختر مقررًا ويشرحه لك مساعدك درسًا بعد درس. كل نجمة درس.",
  empty: "لا توجد مقررات بعد",
  fields: { math: "الرياضيات", physics: "الفيزياء", chemistry: "الكيمياء" },
  problems: {
    offline: "لا يمكن لـ Skyra تحميل المقررات. تحقّق من اتصالك وحاول مجددًا.",
    unknown: "لم تُحمَّل المقررات. حاول مجددًا بعد لحظة.",
  },
}

const counted = {
  en: {
    stars: ["", "1 star", "# stars", "# stars", "# stars", "# stars"],
    chapters: ["No chapters", "1 chapter", "# chapters", "# chapters", "# chapters", "# chapters"],
    lessons: ["No lessons yet", "1 lesson", "# lessons", "# lessons", "# lessons", "# lessons"],
  },
  ar: {
    stars: ["", "نجمة واحدة", "نجمتان", "# نجوم", "# نجمة", "# نجمة"],
    chapters: ["لا توجد فصول", "فصل واحد", "فصلان", "# فصول", "# فصلًا", "# فصل"],
    lessons: ["لا توجد دروس بعد", "درس واحد", "درسان", "# دروس", "# درسًا", "# درس"],
  },
}

export function useSubjectWords() {
  const { language } = useLook()
  const words = language === "ar" ? ar : en
  const count = (kind: keyof (typeof counted)["en"], value: number) => counted[language][kind][form(value)]!.replace("#", String(value))
  return { ...words, count, tally: (lit: number, total: number) => (!lit && !total ? "" : lit < total ? words.of(lit, total) : `${lit} ★`) }
}
