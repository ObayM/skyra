import { expect, test } from "bun:test"
import { firstLanguage, languageOf } from "../../app/lesson.mjs"

test("a set teaching language wins over the message", () => {
  expect(languageOf("ar", "How do I differentiate sin x?", "en")).toBe("ar")
  expect(languageOf("en", "اشرح لي الاشتقاق", "ar")).toBe("en")
})

test("follow me takes the script of the first message", () => {
  expect(languageOf("follow", "How do I differentiate sin x?", "ar")).toBe("en")
  expect(languageOf("follow", "اشرح لي مشتقة $\\sin x$ و $\\cos x$", "en")).toBe("ar")
  expect(languageOf("follow", "ازيك", "en")).toBe("ar")
})

test("a message with no letters falls back to the interface language", () => {
  expect(languageOf("follow", "$2 + 2$", "ar")).toBe("ar")
  expect(languageOf("follow", "12 + 3 = ?", "en")).toBe("en")
  expect(languageOf("follow", "", "ar")).toBe("ar")
})

test("old chats get the language of their first learner message", () => {
  expect(firstLanguage([{ role: "agent", text: "Hello" }, { role: "learner", text: "يب اشرح" }, { role: "learner", text: "explain" }])).toBe("ar")
  expect(firstLanguage([{ role: "check", text: "" }, { role: "learner", text: "why does soap clean grease" }])).toBe("en")
  expect(firstLanguage([{ role: "agent", text: "مرحبا" }])).toBe("")
})
