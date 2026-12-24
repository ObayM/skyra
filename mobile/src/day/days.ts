import { forecast, reviewedOn } from "../../../app/reviews.mjs"
import type { Card } from "../data/records"
import { wordsIn, type Language } from "./words"

const daysAhead = 60

export function dueByDay(cards: Card[], limit: number, today: string, days = daysAhead): number[] {
  const leftToday = Math.max(0, limit - reviewedOn(cards, today))
  let waiting = 0
  return forecast(cards, today, days).map((added: number, day: number) => {
    waiting += added
    return Math.min(waiting, day ? limit : leftToday)
  })
}

export function daysFor(cards: Card[], limit: number, today: string, language: Language) {
  const words = wordsIn(language)
  return JSON.stringify({
    from: today,
    rtl: language === "ar",
    reminder: words.reminder,
    days: dueByDay(cards, limit, today).map(count => ({ count, text: words.count("due", count), label: words.count("beside", count) })),
  })
}
