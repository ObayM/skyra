import type { ErrorKind } from "../live/shape"
import { useLook } from "../theme"

const en = {
  ask: "Ask",
  askHint: "Ask about this part",
  tellHint: "Ask anything",
  send: "Send",
  stop: "Stop the reply",
  thinking: "Skyra is thinking",
  readingPage: (page: number) => `Reading page ${page}`,
  connecting: "Connecting to your computer",
  away: "Skyra cannot reach your computer. Skyra will answer when your computer is on and online.",
  nextLesson: "Next lesson",
  toExercise: "Back to the exercise",
  nextStep: "Next step",
  myTurn: "Got it, my turn",
  didntClick: "It didn't click",
  newLesson: "New lesson",
  whatToLearn: "What do you want to learn?",
  fromBooks: "Next in this subject",
  errors: {
    signed_out: agent => `${agent} is not signed in on your computer. Sign in there, then try again.`,
    limit: (agent, until) => (until ? `Your ${agent} subscription reached its limit until ${until}. Try again then.` : `Your ${agent} subscription reached its limit for now. Try again later.`),
    offline: agent => `Your computer cannot reach ${agent}. Check its internet connection, then try again.`,
    missing: agent => `Skyra cannot find ${agent} on your computer. Install it there, then try again.`,
    folder_gone: () => "This subject's folder is not on your computer. Put it back, then try again.",
    mathly_out: () => "Your computer is signed out of Mathly. Sign in there, then try again.",
    cut: () => "This reply stopped before it finished. Try again.",
    images: () => "This model cannot see photos. Pick another model, then try again.",
    unknown: () => "Something went wrong on Skyra's side. Try again, or start a new lesson.",
  } as Record<string, (agent: string, until: string) => string>,
  keyErrors: {
    signed_out: "The API key did not work. Check it in Settings, then try again.",
    limit: "Your API key reached its limit for now. Wait a little or check your credit, then try again.",
    offline: "Skyra cannot reach the API address. Check your connection, then try again.",
    images: "This model cannot see photos. Pick another model in Settings, then try again.",
    mathly_out: "This phone is signed out of Mathly. Sign in to continue.",
  } as Record<string, string>,
}

const ar: typeof en = {
  ask: "اسأل",
  askHint: "اسأل عن هذا الجزء",
  tellHint: "اسأل عن أي شيء",
  send: "إرسال",
  stop: "إيقاف الرد",
  thinking: "يفكّر Skyra",
  readingPage: page => `يقرأ الصفحة ${page}`,
  connecting: "جارٍ الاتصال بحاسوبك",
  away: "لا يمكن لـ Skyra الوصول إلى حاسوبك. سيجيبك عندما يكون حاسوبك قيد التشغيل ومتصلًا بالإنترنت.",
  nextLesson: "الدرس التالي",
  toExercise: "العودة إلى التمرين",
  nextStep: "الخطوة التالية",
  myTurn: "فهمت، دوري الآن",
  didntClick: "لم تتضح الفكرة",
  newLesson: "درس جديد",
  whatToLearn: "ماذا تريد أن تتعلّم؟",
  fromBooks: "التالي في هذه المادة",
  errors: {
    signed_out: agent => `لم يتم تسجيل الدخول إلى \u2068${agent}\u2069 على حاسوبك. سجّل الدخول هناك، ثم حاول مجددًا.`,
    limit: (agent, until) => (until ? `بلغ اشتراكك في \u2068${agent}\u2069 حدّه حتى ${until}. حاول مجددًا حينها.` : `بلغ اشتراكك في \u2068${agent}\u2069 حدّه حاليًا. حاول لاحقًا.`),
    offline: agent => `لا يمكن لحاسوبك الوصول إلى \u2068${agent}\u2069. تحقّق من اتصاله بالإنترنت، ثم حاول مجددًا.`,
    missing: agent => `لم يعثر Skyra على \u2068${agent}\u2069 على حاسوبك. ثبّته هناك، ثم حاول مجددًا.`,
    folder_gone: () => "مجلد هذه المادة غير موجود على حاسوبك. أعِده إلى مكانه، ثم حاول مجددًا.",
    mathly_out: () => "تم تسجيل الخروج من Mathly على حاسوبك. سجّل الدخول هناك، ثم حاول مجددًا.",
    cut: () => "توقف هذا الرد قبل أن يكتمل. حاول مجددًا.",
    images: () => "لا يستطيع هذا النموذج رؤية الصور. اختر نموذجًا آخر، ثم حاول مجددًا.",
    unknown: () => "حدث خلل من جهة Skyra. حاول مجددًا، أو ابدأ درسًا جديدًا.",
  },
  keyErrors: {
    signed_out: "لم يعمل مفتاح API. تحقّق منه في الإعدادات، ثم حاول مجددًا.",
    limit: "بلغ مفتاح API حدّه حاليًا. انتظر قليلًا أو تحقّق من رصيدك، ثم حاول مجددًا.",
    offline: "لا يمكن لـ Skyra الوصول إلى عنوان API. تحقّق من اتصالك، ثم حاول مجددًا.",
    images: "لا يستطيع هذا النموذج رؤية الصور. اختر نموذجًا آخر في الإعدادات، ثم حاول مجددًا.",
    mathly_out: "تم تسجيل الخروج من Mathly على هذا الهاتف. سجّل الدخول للمتابعة.",
  },
}

function untilIn(language: string, resetsAt: string) {
  const at = new Date(resetsAt)
  if (Number.isNaN(at.getTime())) return ""
  const today = at.toDateString() === new Date().toDateString()
  return at.toLocaleString(language, { ...(today ? {} : { weekday: "long" }), hour: "numeric", minute: "2-digit" })
}

export function useLessonWords() {
  const { language } = useLook()
  const words = language === "ar" ? ar : en
  return {
    ...words,
    error(kind: ErrorKind, agent: string, resetsAt: string, keyed: boolean) {
      if (keyed && words.keyErrors[kind]) return words.keyErrors[kind]!
      const about = kind.startsWith("no_") ? "missing" : kind
      return (words.errors[about] ?? words.errors.unknown!)(agent, resetsAt && untilIn(language, resetsAt))
    },
  }
}
