const ARABIC = /[؀-ۿݐ-ݿࢠ-ࣿﭐ-﷿ﹰ-﻿]+/g
const LATIN = /[A-Za-zÀ-ɏ]+/g

const FILES = /"[^"\n]*[\\/][^"\n]*"|(?:[A-Za-z]:)?[\\/][^\n"]*?\.\w{2,4}\b|[\w ()-]+\.(?:pdf|docx?|pptx?|txt|md|png|jpe?g)\b/gi

export function languageOf(teaching, text, fallback) {
    if (teaching && teaching !== "follow")
        return teaching
    const words = (text ?? "").replace(/\$[^$]*\$/g, "")
    const typed = words.replace(FILES, " ")
    const said = typed.search(ARABIC) < 0 && typed.search(LATIN) < 0 ? words : typed
    const arabic = said.match(ARABIC)?.length ?? 0
    const latin = said.match(LATIN)?.length ?? 0
    if (!arabic && !latin)
        return fallback
    const opensInArabic = arabic && (!latin || said.search(ARABIC) < said.search(LATIN))
    return arabic > latin || (opensInArabic && arabic * 2 >= latin) ? "ar" : "en"
}

export function firstLanguage(messages) {
    const first = messages.find(message => ["learner", "check"].includes(message.role) && message.text)
    return first ? languageOf("follow", first.text, "") : ""
}

const MATH_SUBJECTS = /math|geometr|algebra|calculus|trig|statist|رياض|هندس|جبر|تفاضل|تكامل|مثلث|إحصاء|احصاء/i

export function subjectNotation(subject) {
    return subject?.notation ?? (MATH_SUBJECTS.test(subject?.name ?? "") ? "book" : "latin")
}

export function mathNotation(language, subject) {
    return language === "ar" && (!subject || subjectNotation(subject) === "book") ? "ar" : "latin"
}

export function courseOpening(title, course) {
    return `<course_start>The learner opened the lesson "${title}"${course ? ` of the course "${course}"` : ""} to learn now.</course_start>`
}

export function courseLessons({ lessons }) {
    return lessons.map(({ key, title, unit, summary, practice }) => ({ id: key, title: title || key, unit: unit ?? "", summary: summary ?? "", practice: !!practice }))
}

export function sameLessons(before = [], after) {
    return before.length === after.length && after.every((lesson, at) => Object.keys(lesson).every(key => lesson[key] === before[at][key]))
}
