import { dayOf } from "./reviews.mjs"

const most = 3
const breakHours = 3

const keyOf = skill => skill.trim().toLowerCase().replace(/\s+/g, " ")
export const lessonOf = star => star.chat || (star.sky ?? "").replace(/^free:/, "")
const askable = (star, now) => !star.held && !!star.at && dayOf(new Date(star.at)) < dayOf(now)

export function recallPicks(stars, now) {
    const open = stars.filter(star => askable(star, now)).sort((a, b) => a.at < b.at ? -1 : a.at > b.at ? 1 : 0)
    const picks = open.slice(-1)
    const fresh = star => picks.length < most && !picks.some(pick => keyOf(pick.skill) === keyOf(star.skill))
    for (const star of open)
        if (fresh(star) && !picks.some(pick => lessonOf(pick) === lessonOf(star)))
            picks.push(star)
    for (const star of open)
        if (fresh(star))
            picks.push(star)
    return picks
}

export function recallNote(stars, lessons, now) {
    const titles = new Map(lessons.map(lesson => [lesson.id, lesson.title]))
    const picks = recallPicks(stars.filter(star => titles.has(lessonOf(star))), now)
    if (!picks.length)
        return ""
    return `\n\n<recall>\n${picks.map(star => `"${star.skill}", from the lesson "${titles.get(lessonOf(star))}"`).join("\n")}\n</recall>`
}

export function heldStars(stars, skill, lessons, now) {
    return stars.filter(star => askable(star, now) && keyOf(star.skill) === keyOf(skill) && lessons.includes(lessonOf(star)))
                .map(star => Object.assign({}, star, { held: now.toISOString() }))
}

export function backNote(last, now) {
    const hours = Math.round((now - Date.parse(last)) / 3600000)
    return hours >= breakHours ? `<back_after>${hours} hours</back_after>` : ""
}
