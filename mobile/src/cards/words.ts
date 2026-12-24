import { form } from "../plural"
import { useLook } from "../theme"

type Plural = [zero: string, one: string, two: string, few: string, many: string, other: string]

const en = {
  cards: "Cards",
  allCards: "All cards",
  freeStudy: "Free study",
  stats: "Stats",
  back: "Back",
  addCard: "Add card",
  noDecks: "Your review cards will be here, one deck for each subject. The agent suggests a few after a lesson, or you can add your own.",
  searchCards: "Search cards",
  clearSearch: "Clear search",
  orders: { due: "Due first", newest: "Newest first", missed: "Most missed" },
  noMatch: "No cards match. Try another word.",
  noCards: "No cards here yet. Add one, or finish a lesson and keep the cards the agent suggests.",
  dueToday: "due today",
  tomorrow: "tomorrow",
  deleted: "Card deleted",
  undo: "Undo",
  editCard: "Edit card",
  newCard: "New card",
  deleteCard: "Delete card",
  question: "Question",
  answer: "Answer",
  subject: "Subject",
  mathHint: "Put math between dollar signs, like $x^2$.",
  removeScene: "Remove scene",
  removePicture: "Remove picture",
  removeVersion: "Remove version",
  preview: "Preview",
  keepEditing: "Keep editing",
  saveCard: "Save card",
  writeBoth: "Write both sides first",
  questionHere: "Your question shows here",
  answerHere: "Your answer shows here",
  notSaved: "Your changes are not saved.",
  discard: "Discard",
  noStats: "Once you have review cards, this page shows what is coming and what you remember.",
  nextDays: "Next 30 days",
  today: "Today",
  remember: "How much you remember",
  missMost: "Cards you miss most",
}

const ar: typeof en = {
  cards: "البطاقات",
  allCards: "كل البطاقات",
  freeStudy: "الدراسة الحرة",
  stats: "الإحصائيات",
  back: "رجوع",
  addCard: "إضافة بطاقة",
  noDecks: "ستظهر بطاقات مراجعتك هنا، مجموعة لكل مادة. يقترح المساعد بعضها بعد كل درس، أو يمكنك إضافة بطاقاتك بنفسك.",
  searchCards: "البحث في البطاقات",
  clearSearch: "مسح البحث",
  orders: { due: "المستحقة أولًا", newest: "الأحدث أولًا", missed: "الأكثر نسيانًا" },
  noMatch: "لا توجد بطاقات مطابقة. جرّب كلمة أخرى.",
  noCards: "لا توجد بطاقات هنا بعد. أضف واحدة، أو أنهِ درسًا واحتفظ بالبطاقات التي يقترحها المساعد.",
  dueToday: "مستحقة اليوم",
  tomorrow: "غدًا",
  deleted: "تم حذف البطاقة",
  undo: "تراجع",
  editCard: "تعديل البطاقة",
  newCard: "بطاقة جديدة",
  deleteCard: "حذف البطاقة",
  question: "السؤال",
  answer: "الإجابة",
  subject: "المادة",
  mathHint: "ضع العبارات الرياضية بين علامتَي دولار، مثل \u2066$x^2$\u2069.",
  removeScene: "إزالة المشهد",
  removePicture: "إزالة الصورة",
  removeVersion: "إزالة النسخة",
  preview: "معاينة",
  keepEditing: "متابعة التعديل",
  saveCard: "حفظ البطاقة",
  writeBoth: "اكتب الوجهين أولًا",
  questionHere: "يظهر سؤالك هنا",
  answerHere: "تظهر إجابتك هنا",
  notSaved: "لم تُحفظ تغييراتك.",
  discard: "تجاهل",
  noStats: "عندما تصبح لديك بطاقات مراجعة، تعرض هذه الصفحة ما هو قادم وما تتذكره.",
  nextDays: "الأيام الـ 30 القادمة",
  today: "اليوم",
  remember: "مقدار ما تتذكره",
  missMost: "البطاقات التي تنساها أكثر",
}

const counted = {
  en: {
    cards: ["0 cards", "1 card", "# cards", "# cards", "# cards", "# cards"],
    due: ["", "1 review due", "# reviews due", "# reviews due", "# reviews due", "# reviews due"],
    review: ["", "Review 1 card", "Review # cards", "Review # cards", "Review # cards", "Review # cards"],
    returning: ["No cards come back in the next 30 days.", "1 card comes back in the next 30 days.", "# cards come back in the next 30 days.", "# cards come back in the next 30 days.", "# cards come back in the next 30 days.", "# cards come back in the next 30 days."],
    missed: ["never missed", "missed 1 time", "missed # times", "missed # times", "missed # times", "missed # times"],
    days: ["", "in 1 day", "in # days", "in # days", "in # days", "in # days"],
    months: ["", "in 1 month", "in # months", "in # months", "in # months", "in # months"],
    years: ["", "in 1 year", "in # years", "in # years", "in # years", "in # years"],
  },
  ar: {
    cards: ["0 بطاقات", "بطاقة واحدة", "بطاقتان", "# بطاقات", "# بطاقة", "# بطاقة"],
    due: ["", "مراجعة واحدة مستحقة", "مراجعتان مستحقتان", "# مراجعات مستحقة", "# مراجعة مستحقة", "# مراجعة مستحقة"],
    review: ["", "مراجعة بطاقة واحدة", "مراجعة بطاقتين", "مراجعة # بطاقات", "مراجعة # بطاقة", "مراجعة # بطاقة"],
    returning: ["لا توجد بطاقات تعود خلال الأيام الـ 30 القادمة.", "تعود بطاقة واحدة خلال الأيام الـ 30 القادمة.", "تعود بطاقتان خلال الأيام الـ 30 القادمة.", "تعود # بطاقات خلال الأيام الـ 30 القادمة.", "تعود # بطاقة خلال الأيام الـ 30 القادمة.", "تعود # بطاقة خلال الأيام الـ 30 القادمة."],
    missed: ["لم تنسها أبدًا", "نسيتها مرة واحدة", "نسيتها مرتين", "نسيتها # مرات", "نسيتها # مرة", "نسيتها # مرة"],
    days: ["", "بعد يوم واحد", "بعد يومين", "بعد # أيام", "بعد # يومًا", "بعد # يوم"],
    months: ["", "بعد شهر واحد", "بعد شهرين", "بعد # أشهر", "بعد # شهرًا", "بعد # شهر"],
    years: ["", "بعد سنة واحدة", "بعد سنتين", "بعد # سنوات", "بعد # سنة", "بعد # سنة"],
  },
} satisfies Record<string, Record<string, Plural>>

export type Words = ReturnType<typeof wordsIn>

export function wordsIn(language: "en" | "ar") {
  const inArabic = language === "ar"
  const words = inArabic ? ar : en
  const count = (kind: keyof (typeof counted)["en"], value: number) => counted[language][kind][form(value)].replace("#", String(value))
  return {
    ...words,
    count,
    version: (number: number) => (inArabic ? `النسخة ${number}` : `Version ${number}`),
    returns(days: number) {
      if (days <= 0) return words.dueToday
      if (days === 1) return words.tomorrow
      if (days < 31) return count("days", days)
      return days < 365 ? count("months", Math.round(days / 30.4)) : count("years", Math.round(days / 365))
    },
    knew: (percent: number) => (inArabic ? `في الأيام الـ 30 الماضية، بقيت متذكرًا ${percent}% من بطاقاتك عند عودتها.` : `In the last 30 days you still knew ${percent}% of your cards when they came back.`),
    tooFew: (enough: number, done: number) => (inArabic ? `يظهر هذا بعد ${enough} مراجعة. لقد أنجزت ${done} حتى الآن.` : `This shows after ${enough} reviews. You have done ${done} so far.`),
    date: (day: string, month: "long" | "short") => new Date(`${day}T12:00`).toLocaleDateString(inArabic ? "ar-EG-u-nu-latn" : "en-GB", { day: "numeric", month }),
  }
}

export const useWords = () => wordsIn(useLook().language)
