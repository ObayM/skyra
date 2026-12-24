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

export function mathlyOpening(title, course) {
    return `<mathly_start>The learner picked the lesson "${title}"${course ? ` from the course "${course}"` : ""} on Mathly to learn now.</mathly_start>`
}

export function courseLessons({ units = [] }) {
    return [].concat(...units.map(unit => unit.lessons.map(lesson => ({ id: lesson.key, title: lesson.title || lesson.key, unit: unit.name ?? "", summary: lesson.summary ?? "" }))))
}
