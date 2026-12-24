import { useLook } from "./theme"

type Plural = [zero: string, one: string, two: string, few: string, many: string, other: string]

const en = {
  pairTitle: "Skyra on your phone",
  pairHow: "On your computer, open Skyra, then Settings, then Phone. Scan the code it shows.",
  scan: "Scan code",
  aim: "Point the camera at the code on your computer.",
  cancel: "Cancel",
  cameraOff: "Skyra cannot use the camera. Allow it in Android settings, then try again.",
  openSettings: "Open settings",
  signingIn: "Signing in",
  gettingSky: "Setting up your phone",
  gettingSkyMore: "Your cards and lessons are on their way. The first time takes about a minute.",
  refused: {
    notSkyra: "That is not a Skyra code. Scan the one in Settings, then Phone.",
    incomplete: "That is not a Skyra code. Scan the one in Settings, then Phone.",
    malformed: "That is not a Skyra code. Scan the one in Settings, then Phone.",
    expired: "That code expired. Show a new one on your computer.",
    tooMany: "Too many tries. Wait an hour, then try again.",
    offline: "Skyra cannot reach its server. Check your connection, then try again.",
    server: "Skyra cannot sign in right now. Try again in a few minutes.",
  },
  offline: "Skyra cannot reach its server. Check your connection, then try again.",
  tryAgain: "Try again",
  morning: "Good morning",
  afternoon: "Good afternoon",
  evening: "Good evening",
  noneDue: "No reviews due today",
  start: "Start",
  continueLesson: "Continue",
  today: "Today",
  lessons: "Lessons",
  freeStudy: "Free study",
  noLessons: "No lessons here yet. Lessons you learn on your computer show here.",
  showAnswer: "Show answer",
  again: "Again",
  hard: "Hard",
  good: "Good",
  easy: "Easy",
  tomorrow: "tomorrow",
  close: "Close",
  undo: "Undo",
  skip: "Skip today",
  finish: "Finish",
  keepGoing: "Keep going",
  next: "Continue",
  check: "Check",
  toLesson: "Back to the lesson",
  done: "Done",
  signOut: "Sign out",
  signOutTitle: "Sign out on this phone?",
  signOutMore: "Your cards and lessons stay in your account.",
  signedOut: "This phone was signed out. Scan a new code on your computer to sign in again.",
}

const ar: typeof en = {
  pairTitle: "Skyra على هاتفك",
  pairHow: "على حاسوبك، افتح Skyra ثم الإعدادات ثم الهاتف. امسح الرمز الذي يظهر.",
  scan: "مسح الرمز",
  aim: "وجّه الكاميرا إلى الرمز على حاسوبك.",
  cancel: "إلغاء",
  cameraOff: "لا يمكن لـ Skyra استخدام الكاميرا. اسمح باستخدامها في إعدادات Android، ثم حاول مجددًا.",
  openSettings: "فتح الإعدادات",
  signingIn: "جارٍ تسجيل الدخول",
  gettingSky: "جارٍ تجهيز هاتفك",
  gettingSkyMore: "بطاقاتك ودروسك في الطريق. تستغرق المرة الأولى نحو دقيقة.",
  refused: {
    notSkyra: "هذا ليس رمز Skyra. امسح الرمز الموجود في الإعدادات ثم الهاتف.",
    incomplete: "هذا ليس رمز Skyra. امسح الرمز الموجود في الإعدادات ثم الهاتف.",
    malformed: "هذا ليس رمز Skyra. امسح الرمز الموجود في الإعدادات ثم الهاتف.",
    expired: "انتهت صلاحية هذا الرمز. اعرض رمزًا جديدًا على حاسوبك.",
    tooMany: "محاولات كثيرة. انتظر ساعة، ثم حاول مجددًا.",
    offline: "لا يمكن لـ Skyra الوصول إلى خادمه. تحقّق من اتصالك، ثم حاول مجددًا.",
    server: "لا يمكن لـ Skyra تسجيل الدخول الآن. حاول مجددًا بعد بضع دقائق.",
  },
  offline: "لا يمكن لـ Skyra الوصول إلى خادمه. تحقّق من اتصالك، ثم حاول مجددًا.",
  tryAgain: "حاول مجددًا",
  morning: "صباح الخير",
  afternoon: "مساء الخير",
  evening: "مساء الخير",
  noneDue: "لا توجد مراجعات مستحقة اليوم",
  start: "بدء",
  continueLesson: "متابعة",
  today: "اليوم",
  lessons: "الدروس",
  freeStudy: "الدراسة الحرة",
  noLessons: "لا توجد دروس هنا بعد. تظهر هنا الدروس التي تتعلمها على حاسوبك.",
  showAnswer: "عرض الإجابة",
  again: "مجددًا",
  hard: "صعب",
  good: "جيد",
  easy: "سهل",
  tomorrow: "غدًا",
  close: "إغلاق",
  undo: "تراجع",
  skip: "تخطّي اليوم",
  finish: "إنهاء",
  keepGoing: "مواصلة",
  next: "متابعة",
  check: "تحقق",
  toLesson: "العودة إلى الدرس",
  done: "تم",
  signOut: "تسجيل الخروج",
  signOutTitle: "تسجيل الخروج من هذا الهاتف؟",
  signOutMore: "تبقى بطاقاتك ودروسك في حسابك.",
  signedOut: "تم تسجيل الخروج من هذا الهاتف. امسح رمزًا جديدًا على حاسوبك لتسجيل الدخول مجددًا.",
}

const counted = {
  en: {
    due: ["No reviews due", "1 review due", "# reviews due", "# reviews due", "# reviews due", "# reviews due"],
    left: ["", "1 card left", "# cards left", "# cards left", "# cards left", "# cards left"],
    repeats: ["", "1 card to see again", "# cards to see again", "# cards to see again", "# cards to see again", "# cards to see again"],
    back: ["", "1 card comes back tomorrow.", "# cards come back tomorrow.", "# cards come back tomorrow.", "# cards come back tomorrow.", "# cards come back tomorrow."],
    more: ["", "1 more card is due today.", "# more cards are due today.", "# more cards are due today.", "# more cards are due today.", "# more cards are due today."],
    days: ["today", "1 day", "# days", "# days", "# days", "# days"],
    months: ["", "1 month", "# months", "# months", "# months", "# months"],
    years: ["", "1 year", "# years", "# years", "# years", "# years"],
  },
  ar: {
    due: ["لا توجد مراجعات مستحقة", "مراجعة واحدة مستحقة", "مراجعتان مستحقتان", "# مراجعات مستحقة", "# مراجعة مستحقة", "# مراجعة مستحقة"],
    left: ["", "بطاقة واحدة متبقية", "بطاقتان متبقيتان", "# بطاقات متبقية", "# بطاقة متبقية", "# بطاقة متبقية"],
    repeats: ["", "بطاقة واحدة لإعادتها", "بطاقتان لإعادتهما", "# بطاقات لإعادتها", "# بطاقة لإعادتها", "# بطاقة لإعادتها"],
    back: ["", "تعود بطاقة واحدة غدًا.", "تعود بطاقتان غدًا.", "تعود # بطاقات غدًا.", "تعود # بطاقة غدًا.", "تعود # بطاقة غدًا."],
    more: ["", "بطاقة واحدة أخرى مستحقة اليوم.", "بطاقتان أخريان مستحقتان اليوم.", "# بطاقات أخرى مستحقة اليوم.", "# بطاقة أخرى مستحقة اليوم.", "# بطاقة أخرى مستحقة اليوم."],
    days: ["اليوم", "يوم واحد", "يومان", "# أيام", "# يومًا", "# يوم"],
    months: ["", "شهر واحد", "شهران", "# أشهر", "# شهرًا", "# شهر"],
    years: ["", "سنة واحدة", "سنتان", "# سنوات", "# سنة", "# سنة"],
  },
} satisfies Record<string, Record<string, Plural>>

function form(count: number) {
  if (count <= 2) return count
  const rest = count % 100
  return rest >= 3 && rest <= 10 ? 3 : rest >= 11 ? 4 : 5
}

export type Counted = keyof (typeof counted)["en"]

export function wordsIn(language: "en" | "ar") {
  const count = (kind: Counted, value: number) => counted[language][kind][form(value)].replace("#", String(value))
  return {
    ...(language === "ar" ? ar : en),
    count,
    knew: (first: number, total: number) => (language === "ar" ? `انتهيت. عرفت ${first} من ${total} من البطاقات من المرة الأولى.` : `Done. You knew ${first} of ${total} ${total === 1 ? "card" : "cards"} the first time.`),
    connect: (name: string) => (language === "ar" ? `الاتصال بـ \u2068${name}\u2069` : `Connect to ${name}`),
    step: (at: number, total: number) => (language === "ar" ? `الخطوة ${at} من ${total}` : `Step ${at} of ${total}`),
    wait(days: number) {
      if (days === 1) return language === "ar" ? ar.tomorrow : en.tomorrow
      if (days < 31) return count("days", days)
      return days < 365 ? count("months", Math.round(days / 30.4)) : count("years", Math.round(days / 365))
    },
  }
}

export const useWords = () => wordsIn(useLook().language)
