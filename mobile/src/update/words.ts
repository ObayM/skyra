import type { Update } from "./updates"

const en = {
  updates: "Updates",
  current: "Up to date",
  checking: "Checking for updates",
  failed: "Skyra could not check for updates. Try again later.",
  waiting: "Version # will download on Wi-Fi",
  downloading: "Downloading version #",
  ready: "Version # is ready",
  install: "Install",
  check: "Check again",
}

const ar: typeof en = {
  updates: "التحديثات",
  current: "لديك أحدث إصدار",
  checking: "جارٍ البحث عن تحديثات",
  failed: "تعذّر على Skyra البحث عن تحديثات. حاول مجددًا لاحقًا.",
  waiting: "سيُنزَّل الإصدار # عند الاتصال بشبكة Wi-Fi",
  downloading: "جارٍ تنزيل الإصدار #",
  ready: "الإصدار # جاهز",
  install: "تثبيت",
  check: "البحث مجددًا",
}

export function wordsIn(language: "en" | "ar") {
  const words = language === "ar" ? ar : en
  return { ...words, line: (update: Update) => words[update.phase].replace("#", "version" in update ? update.version : "") }
}
