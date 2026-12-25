import { form } from "../../src/plural"
import { useSettings } from "./Settings"

const en = {
  again: "Again",
  good: "Good",
  exercise: "Exercise",
  exerciseOf: (number: number, total: number) => `Exercise ${number} of ${total}`,
  hint: "Hint",
  showAnswer: "Show answer",
  tryAgain: "Try again",
  right: "Right.",
  learned: "Right. That one is yours now",
  held: "Right. You still know this one",
  earlier: "From an earlier lesson",
  notYet: "Not yet.",
  padLine: (line: number) => `Line ${line} on your pad`,
  switched: (name: string) => `Switched to \u2068${name}\u2069`,
  reviewCards: "Review cards",
  keepCard: "Keep this card",
  noCards: "Keep none",
  saveCards: (count: number) => `Save ${count} ${count === 1 ? "card" : "cards"}`,
  cardsSaved: (count: number) => `Saved ${count} ${count === 1 ? "card" : "cards"}. ${count === 1 ? "It comes" : "They come"} back for review in a few days.`,
  markLine: (number: number, result: string) => `Question ${number}, ${({ right: "right.", partly: "partly right." } as Record<string, string>)[result] ?? "not yet."}`,
  examLine: (right: number, total: number) => `${right} of ${total} right`,
  noScene: "Skyra cannot draw this scene on your phone yet. Open it on your computer.",
  noMessage: "Skyra cannot show this part on your phone yet. Open it on your computer.",
}

const cardsIn = (count: number) => ["", "بطاقة واحدة", "بطاقتين", `${count} بطاقات`, `${count} بطاقة`, `${count} بطاقة`][form(count)]

const ar: typeof en = {
  again: "مجددًا",
  good: "جيد",
  exercise: "تمرين",
  exerciseOf: (number, total) => `تمرين ${number} من ${total}`,
  hint: "تلميح",
  showAnswer: "عرض الإجابة",
  tryAgain: "حاول مجددًا",
  right: "صحيح.",
  learned: "صحيح. هذه النجمة لك الآن",
  held: "صحيح. ما زلت تعرف هذا",
  earlier: "من درس سابق",
  notYet: "ليس بعد.",
  padLine: line => `السطر ${line} على لوحك`,
  switched: name => `تم التبديل إلى \u2068${name}\u2069`,
  reviewCards: "بطاقات المراجعة",
  keepCard: "الاحتفاظ بهذه البطاقة",
  noCards: "عدم الاحتفاظ بأي بطاقة",
  saveCards: count => `حفظ ${cardsIn(count)}`,
  cardsSaved: count => `تم حفظ ${cardsIn(count)}. ${count === 2 ? "تعودان" : "تعود"} للمراجعة خلال أيام قليلة.`,
  markLine: (number, result) => `السؤال ${number}، ${({ right: "صحيح.", partly: "صحيح جزئيًا." } as Record<string, string>)[result] ?? "ليس بعد."}`,
  examLine: (right, total) => `${right} من ${total} صحيحة`,
  noScene: "لا يستطيع Skyra رسم هذا المشهد على هاتفك بعد. افتحه على حاسوبك.",
  noMessage: "لا يستطيع Skyra عرض هذا الجزء على هاتفك بعد. افتحه على حاسوبك.",
}

export const useWords = () => (useSettings().language === "ar" ? ar : en)
