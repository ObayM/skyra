import { useLook } from "../theme"

const en = {
  ask: "Ask with a photo",
  add: "Add a photo",
  short: "Photo",
  take: "Take photo",
  choose: "Choose from your photos",
  turn: "Rotate photo",
  again: "Take again",
  problem: "A problem",
  working: "My working",
  use: "Use photo",
  remove: "Remove photo",
  failed: "Skyra could not open that photo. Try another one.",
}

const ar: typeof en = {
  ask: "اسأل بصورة",
  add: "أضف صورة",
  short: "صورة",
  take: "التقاط صورة",
  choose: "الاختيار من صورك",
  turn: "تدوير",
  again: "إعادة الالتقاط",
  problem: "مسألة",
  working: "حلّي",
  use: "استخدام الصورة",
  remove: "إزالة الصورة",
  failed: "لا يمكن لـ Skyra فتح هذه الصورة. جرّب صورة أخرى.",
}

export const usePhotoWords = () => (useLook().language === "ar" ? ar : en)
