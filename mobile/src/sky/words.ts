type Plural = [one: string, two: string, few: string, many: string, other: string]

const en = {
  title: "Sky",
  empty: "Every concept you learn becomes a star here. The first one appears when you learn something in a lesson.",
  wholeSky: "Whole sky",
  due: "Due for review today",
  tomorrow: "Comes back tomorrow",
  noCards: "No review cards yet",
  planned: "You have not learned this yet",
  noStars: "No stars in this lesson yet",
  openLesson: "Open lesson",
}

const ar: typeof en = {
  title: "السماء",
  empty: "كل مفهوم تتعلمه يصبح نجمة هنا. تظهر النجمة الأولى عندما تتعلم شيئًا في درس.",
  wholeSky: "السماء كاملة",
  due: "مستحقة للمراجعة اليوم",
  tomorrow: "تعود غدًا",
  noCards: "لا توجد بطاقات مراجعة بعد",
  planned: "لم تتعلم هذا بعد",
  noStars: "لا توجد نجوم في هذا الدرس بعد",
  openLesson: "فتح الدرس",
}

const counted = {
  en: {
    stars: ["1 star", "# stars", "# stars", "# stars", "# stars"],
    review: ["Review 1 card", "Review # cards", "Review # cards", "Review # cards", "Review # cards"],
    days: ["Comes back in 1 day", "Comes back in # days", "Comes back in # days", "Comes back in # days", "Comes back in # days"],
    months: ["Comes back in 1 month", "Comes back in # months", "Comes back in # months", "Comes back in # months", "Comes back in # months"],
    years: ["Comes back in 1 year", "Comes back in # years", "Comes back in # years", "Comes back in # years", "Comes back in # years"],
  },
  ar: {
    stars: ["نجمة واحدة", "نجمتان", "# نجوم", "# نجمة", "# نجمة"],
    review: ["مراجعة بطاقة واحدة", "مراجعة بطاقتين", "مراجعة # بطاقات", "مراجعة # بطاقة", "مراجعة # بطاقة"],
    days: ["تعود بعد يوم", "تعود بعد يومين", "تعود بعد # أيام", "تعود بعد # يومًا", "تعود بعد # يوم"],
    months: ["تعود بعد شهر", "تعود بعد شهرين", "تعود بعد # أشهر", "تعود بعد # شهرًا", "تعود بعد # شهر"],
    years: ["تعود بعد سنة", "تعود بعد سنتين", "تعود بعد # سنوات", "تعود بعد # سنة", "تعود بعد # سنة"],
  },
} satisfies Record<string, Record<string, Plural>>

function form(count: number) {
  if (count <= 2) return count - 1
  const rest = count % 100
  return rest >= 3 && rest <= 10 ? 2 : rest >= 11 ? 3 : 4
}

export function skyWordsIn(language: "en" | "ar") {
  const count = (kind: keyof (typeof counted)["en"], value: number) => counted[language][kind][form(value)].replace("#", String(value))
  const words = language === "ar" ? ar : en
  return {
    ...words,
    count,
    back(days: number) {
      if (days <= 1) return words.tomorrow
      if (days < 31) return count("days", days)
      return days < 365 ? count("months", Math.round(days / 30.4)) : count("years", Math.round(days / 365))
    },
  }
}

export type SkyWords = ReturnType<typeof skyWordsIn>

export function statusOf(star: { planned: boolean; due: string[]; back: number | null }, words: SkyWords) {
  if (star.planned) return words.planned
  if (star.due.length) return words.due
  return star.back === null ? words.noCards : words.back(star.back)
}
