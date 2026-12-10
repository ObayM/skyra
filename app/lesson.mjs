const ARABIC = /[؀-ۿݐ-ݿࢠ-ࣿﭐ-﷿ﹰ-﻿]/g
const LATIN = /[A-Za-zÀ-ɏ]/g

export function languageOf(teaching, text, fallback) {
    if (teaching && teaching !== "follow")
        return teaching
    const words = (text ?? "").replace(/\$[^$]*\$/g, "")
    const arabic = (words.match(ARABIC) ?? []).length
    const latin = (words.match(LATIN) ?? []).length
    if (!arabic && !latin)
        return fallback
    return arabic > latin ? "ar" : "en"
}

export function firstLanguage(messages) {
    const first = messages.find(message => ["learner", "check"].includes(message.role) && message.text)
    return first ? languageOf("follow", first.text, "") : ""
}

const LATIN_SUBJECTS = /chem|phys|كيمي|فيزي/i

export function subjectNotation(subject) {
    return subject?.notation ?? (LATIN_SUBJECTS.test(subject?.name ?? "") ? "latin" : "book")
}

export function mathNotation(language, subject) {
    return language === "ar" && (!subject || subjectNotation(subject) === "book") ? "ar" : "latin"
}
