import { useSettings } from "./Settings"

const en = {
  again: "Again",
  good: "Good",
  exercise: "Exercise",
  exerciseOf: (number: number, total: number) => `Exercise ${number} of ${total}`,
  check: "Check",
  hint: "Hint",
  showAnswer: "Show answer",
  tryAgain: "Try again",
  right: "Right.",
  learned: "Right. That one is yours now",
  notYet: "Not yet.",
  padLine: (line: number) => `Line ${line} on your pad`,
  noScene: "Skyra cannot draw this scene on your phone yet. Open it on your computer.",
  noMessage: "Skyra cannot show this part on your phone yet. Open it on your computer.",
}

const ar: typeof en = {
  again: "مجددًا",
  good: "جيد",
  exercise: "تمرين",
  exerciseOf: (number, total) => `تمرين ${number} من ${total}`,
  check: "تحقق",
  hint: "تلميح",
  showAnswer: "عرض الإجابة",
  tryAgain: "حاول مجددًا",
  right: "صحيح.",
  learned: "صحيح. هذه النجمة لك الآن",
  notYet: "ليس بعد.",
  padLine: line => `السطر ${line} على لوحك`,
  noScene: "لا يستطيع Skyra رسم هذا المشهد على هاتفك بعد. افتحه على حاسوبك.",
  noMessage: "لا يستطيع Skyra عرض هذا الجزء على هاتفك بعد. افتحه على حاسوبك.",
}

export const useWords = () => (useSettings().language === "ar" ? ar : en)
