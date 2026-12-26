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
    if (subject?.mathly?.subject && !subject.notation)
        return subject.mathly.subject === "math" ? "book" : "latin"
    return subject?.notation ?? (MATH_SUBJECTS.test(subject?.name ?? "") ? "book" : "latin")
}

export function mathNotation(language, subject) {
    return language === "ar" && (!subject || subjectNotation(subject) === "book") ? "ar" : "latin"
}

export function courseOpening({ id, title }, { mathly, finished = {}, lessons }) {
    const before = finished[id]
    const others = (lessons ?? []).filter(lesson => lesson.id !== id && finished[lesson.id]).map(lesson => `"${lesson.title}"`)
    return `<course_start>The learner opened the lesson "${title}" of the course "${mathly.title}" to learn now.`
        + (before ? ` They finished it on the Skyra site on ${before.at.slice(0, 10)}${before.missed ? `, with ${before.missed} questions still wrong` : ""}, so find what is shaky and work on that, not the whole lesson.` : "")
        + (others.length ? ` Also finished on the site: ${others.join(", ")}.` : "")
        + "</course_start>"
}

export function lessonAfter(subject, id, card) {
    const { finished, mathly } = subject
    const lessons = subject.lessons ?? []
    const others = lessons.filter(lesson => lesson.id !== id)
    const named = card && others.find(lesson => lesson.id === card.key || lesson.title === card.title)
    if (named || card && mathly && !card.key)
        return named ?? null
    const at = lessons.findIndex(lesson => lesson.id === id)
    return at < 0 ? null : lessons.slice(at + 1).find(lesson => !finished?.[lesson.id]) ?? null
}

export function courseLessons({ lessons }) {
    return lessons.map(({ key, title, unit, summary, practice }) => ({ id: key, title: title || key, unit: unit ?? "", summary: summary ?? "", practice: !!practice }))
}

export function sameLessons(before = [], after) {
    return before.length === after.length && after.every((lesson, at) => Object.keys(lesson).every(key => lesson[key] === before[at][key]))
}
