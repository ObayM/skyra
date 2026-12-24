import { form } from "../plural"

type Plural = [zero: string, one: string, two: string, few: string, many: string, other: string]

const en = {
  reminder: "Daily reminder",
  reminderMore: "One notification a day, only when cards are due.",
  reminderTime: "Time",
  reminderBlocked: "Notifications are off for Skyra. Turn them on in Android settings.",
  openSettings: "Open settings",
}

const ar: typeof en = {
  reminder: "تذكير يومي",
  reminderMore: "إشعار واحد في اليوم، فقط عندما تكون هناك بطاقات مستحقة.",
  reminderTime: "الوقت",
  reminderBlocked: "إشعارات Skyra متوقفة. فعّلها من إعدادات Android.",
  openSettings: "فتح الإعدادات",
}

const counted = {
  en: {
    due: ["No reviews due today", "1 review due", "# reviews due", "# reviews due", "# reviews due", "# reviews due"],
    beside: ["No reviews due today", "review due", "reviews due", "reviews due", "reviews due", "reviews due"],
  },
  ar: {
    due: ["لا توجد مراجعات مستحقة اليوم", "مراجعة واحدة مستحقة", "مراجعتان مستحقتان", "# مراجعات مستحقة", "# مراجعة مستحقة", "# مراجعة مستحقة"],
    beside: ["لا توجد مراجعات مستحقة اليوم", "مراجعة مستحقة", "مراجعتان مستحقتان", "مراجعات مستحقة", "مراجعة مستحقة", "مراجعة مستحقة"],
  },
} satisfies Record<string, Record<string, Plural>>

export type Language = "en" | "ar"

export const wordsIn = (language: Language) => ({
  ...(language === "ar" ? ar : en),
  count: (kind: keyof (typeof counted)["en"], value: number) => counted[language][kind][form(value)].replace("#", String(value)),
  time: (minutes: number) => new Date(2000, 0, 1, Math.floor(minutes / 60), minutes % 60).toLocaleTimeString(language === "ar" ? "ar-u-nu-latn" : "en", { hour: "numeric", minute: "2-digit" }),
})
