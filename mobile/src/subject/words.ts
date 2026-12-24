import { form } from "../plural"
import { useLook } from "../theme"

const en = {
  recent: "Recent lessons",
  subjects: "Subjects",
  other: "Other chats",
  startLesson: "Start lesson",
  of: (lit: number, total: number) => `${lit} of ${total} ★`,
  done: (done: number, total: number) => `${done} of ${total} lessons done`,
  both: (first: string, second: string) => `${first}, ${second}`,
  pages: (from: number, to: number) => `Pages ${from} to ${to}`,
  noLessons: "No lessons here yet. Start one below.",
  add: "Add Mathly course",
  pick: "Pick a course to add it as a subject.",
  adding: "Adding the course",
  empty: "No courses yet",
  signIn: "Sign in to Mathly",
  signInMore: "Skyra opens your browser. Mathly's courses show here once you sign in.",
  waiting: "Skyra opened your browser. Finish signing in there.",
  signedIn: "Signed in",
  signOut: "Sign out",
  whenOff: "Its lessons work here even with your computer off.",
  fields: { math: "Maths", physics: "Physics", chemistry: "Chemistry" } as Record<string, string>,
  problems: {
    signed_out: "Signing in to Mathly did not work. Try again.",
    denied: "This Mathly account cannot read lessons here. Sign in with another one.",
    offline: "Skyra cannot reach Mathly. Check your connection and try again.",
    unknown: "Mathly did not answer. Try again in a moment.",
  } as Record<string, string>,
}

const ar: typeof en = {
  recent: "الدروس الأخيرة",
  subjects: "المواد",
  other: "محادثات أخرى",
  startLesson: "بدء الدرس",
  of: (lit, total) => `${lit} من ${total} ★`,
  done: (done, total) => `أُنجز ${done} من ${total} من الدروس`,
  both: (first, second) => `${first}، ${second}`,
  pages: (from, to) => `الصفحات من ${from} إلى ${to}`,
  noLessons: "لا توجد دروس هنا بعد. ابدأ درسًا من الأسفل.",
  add: "إضافة مقرر من Mathly",
  pick: "اختر مقررًا لإضافته كمادة.",
  adding: "تجري إضافة المقرر",
  empty: "لا توجد مقررات بعد",
  signIn: "تسجيل الدخول إلى Mathly",
  signInMore: "يفتح Skyra متصفحك. تظهر مقررات Mathly هنا بمجرد تسجيل دخولك.",
  waiting: "فتح Skyra متصفحك. أكمِل تسجيل الدخول هناك.",
  signedIn: "تم تسجيل الدخول",
  signOut: "تسجيل الخروج",
  whenOff: "تعمل دروسه هنا حتى عندما يكون حاسوبك مغلقًا.",
  fields: { math: "الرياضيات", physics: "الفيزياء", chemistry: "الكيمياء" },
  problems: {
    signed_out: "لم ينجح تسجيل الدخول إلى Mathly. حاول مجددًا.",
    denied: "لا يستطيع حساب Mathly هذا قراءة الدروس هنا. سجّل الدخول بحساب آخر.",
    offline: "لا يمكن لـ Skyra الوصول إلى Mathly. تحقّق من اتصالك وحاول مجددًا.",
    unknown: "لم يستجب Mathly. حاول مجددًا بعد لحظة.",
  },
}

const counted = {
  en: {
    stars: ["", "1 star", "# stars", "# stars", "# stars", "# stars"],
    units: ["No units", "1 unit", "# units", "# units", "# units", "# units"],
    lessons: ["No lessons yet", "1 lesson", "# lessons", "# lessons", "# lessons", "# lessons"],
  },
  ar: {
    stars: ["", "نجمة واحدة", "نجمتان", "# نجوم", "# نجمة", "# نجمة"],
    units: ["لا توجد وحدات", "وحدة واحدة", "وحدتان", "# وحدات", "# وحدة", "# وحدة"],
    lessons: ["لا توجد دروس بعد", "درس واحد", "درسان", "# دروس", "# درسًا", "# درس"],
  },
}

export function useSubjectWords() {
  const { language } = useLook()
  const words = language === "ar" ? ar : en
  const count = (kind: keyof (typeof counted)["en"], value: number) => counted[language][kind][form(value)]!.replace("#", String(value))
  return { ...words, count, tally: (lit: number, total: number) => (!lit && !total ? "" : lit < total ? words.of(lit, total) : `${lit} ★`) }
}
