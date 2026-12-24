import type { Spent } from "../live/key"
import { form } from "../plural"
import { useLook } from "../theme"

const en = {
  whenOff: "When your computer is off",
  add: "Add an API key",
  addMore: "Skyra can answer on this phone with your own key.",
  title: "API key",
  service: "Service",
  custom: "Custom",
  address: "Address",
  key: "Key",
  paste: "Paste your key",
  kept: "Saved only on this phone. Your computer can send its key too, from Settings, then Phone.",
  connect: "Connect",
  connecting: "Connecting",
  model: "Model",
  pick: "Pick a model",
  search: "Search models",
  noMatch: "No models match. Try another word.",
  remove: "Remove key",
  problems: {
    signed_out: "The key did not work. Check it, then connect again.",
    offline: "Skyra cannot reach this address. Check it, then connect again.",
    limit: "This key reached its limit for now.",
    unknown: "Skyra could not read the model list from this address.",
  } as Record<string, string>,
  unused: "Not used this month",
  dollars: (amount: string) => `$${amount} this month`,
  tokens: (count: string) => `${count} tokens this month`,
}

const ar: typeof en = {
  whenOff: "عندما يكون حاسوبك مغلقًا",
  add: "إضافة مفتاح API",
  addMore: "يستطيع Skyra الإجابة على هذا الهاتف بمفتاحك الخاص.",
  title: "مفتاح API",
  service: "الخدمة",
  custom: "مخصّص",
  address: "العنوان",
  key: "المفتاح",
  paste: "الصق مفتاحك",
  kept: "يُحفظ على هذا الهاتف فقط. ويستطيع حاسوبك إرسال مفتاحه أيضًا من الإعدادات ثم الهاتف.",
  connect: "اتصال",
  connecting: "جارٍ الاتصال",
  model: "النموذج",
  pick: "اختر نموذجًا",
  search: "البحث في النماذج",
  noMatch: "لا توجد نماذج مطابقة. جرّب كلمة أخرى.",
  remove: "إزالة المفتاح",
  problems: {
    signed_out: "لم يعمل المفتاح. تحقّق منه، ثم اتصل مجددًا.",
    offline: "لا يمكن لـ Skyra الوصول إلى هذا العنوان. تحقّق منه، ثم اتصل مجددًا.",
    limit: "بلغ هذا المفتاح حدّه حاليًا.",
    unknown: "لم يتمكن Skyra من قراءة قائمة النماذج من هذا العنوان.",
  },
  unused: "لم يُستخدم هذا الشهر",
  dollars: amount => `\u2066$${amount}\u2069 هذا الشهر`,
  tokens: count => `${count} ${{ 3: "رموز", 4: "رمزًا" }[form(Number(count.replace(/\D/g, "")))] ?? "رمز"} هذا الشهر`,
}

const grouped = (count: number) => String(count).replace(/\B(?=(\d{3})+$)/g, ",")

export function useKeyWords() {
  const { language } = useLook()
  const words = language === "ar" ? ar : en
  return {
    ...words,
    spent({ tokens, cost }: Spent) {
      if (!tokens) return words.unused
      return cost === null ? words.tokens(grouped(tokens)) : words.dollars(cost < 0.01 ? "0.01" : cost.toFixed(2))
    },
  }
}
