import { again, good, easy, interval, learned, review } from "./fsrs.mjs"

const scheduled = ["last", "due", "stability", "difficulty", "reps", "lapses", "reviewed"]

export function dayOf(date) {
    const two = n => String(n).padStart(2, "0")
    return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`
}

function dateOf(day) {
    const [year, month, date] = day.split("-").map(Number)
    return new Date(year, month - 1, date)
}

export function after(day, days) {
    const date = dateOf(day)
    date.setDate(date.getDate() + days)
    return dayOf(date)
}

export function between(from, to) {
    return Math.round((dateOf(to) - dateOf(from)) / 86400000)
}

export function made(card, id, now) {
    const today = dayOf(now)
    const memory = learned()
    const start = { last: today, due: after(today, interval(memory.stability)), stability: memory.stability, difficulty: memory.difficulty, reps: 0, lapses: 0 }
    return Object.assign({}, card, { id, created: now.toISOString(), start }, start)
}

export function adopted(card) {
    if (card.start)
        return card
    const start = {}
    for (const key of scheduled) {
        if (card[key] !== undefined)
            start[key] = card[key]
    }
    return Object.assign({}, card, { start })
}

export function replayed(card, answers) {
    const state = Object.assign({ reviewed: "" }, card.start)
    for (const answer of answers.filter(answer => answer.card === card.id && !answer.repeat).sort((a, b) => a.at.localeCompare(b.at))) {
        if (answer.day === state.reviewed)
            continue
        Object.assign(state, review(state, between(state.last, answer.day), answer.grade), {
            last: answer.day,
            reviewed: answer.day,
            due: after(answer.day, answer.days),
            reps: state.reps + 1,
            lapses: state.lapses + (answer.grade === again ? 1 : 0)
        })
    }
    return Object.assign({}, card, state)
}

export function choices(card, today, random) {
    const days = [1]
    for (let grade = again + 1; grade <= easy; grade++) {
        const memory = review(card, between(card.last, today), grade)
        const least = grade < good ? 1 : days[days.length - 1] + 1
        days.push(Math.max(least, interval(memory.stability, random)))
    }
    return days
}

export function isDue(card, today) {
    return card.due <= today && card.skipped !== today
}

export function due(cards, today, inDeck) {
    return cards.filter(card => isDue(card, today) && (!inDeck || inDeck(card)))
                .sort((a, b) => a.due.localeCompare(b.due) || a.created.localeCompare(b.created) || a.id.localeCompare(b.id))
}

export function reviewedOn(cards, day) {
    return cards.filter(card => card.reviewed === day).length
}

export function face(card) {
    const all = [card].concat(card.versions ?? [])
    return all[card.reps % all.length]
}

export function begin(ids) {
    return { waiting: ids, repeats: [], total: ids.length, firstTime: 0, past: [] }
}

export function current(session) {
    return session.waiting[0] ?? session.repeats[0] ?? ""
}

export function repeating(session) {
    return !session.waiting.length && session.repeats.length > 0
}

function next(session, fields, effect) {
    const before = Object.assign({}, session)
    delete before.past
    return Object.assign({}, session, fields, { past: session.past.concat([{ before, effect }]) })
}

export function answered(session, grade, effect) {
    const id = current(session)
    const missed = grade === again
    if (repeating(session))
        return next(session, { repeats: session.repeats.slice(1).concat(missed ? [id] : []) }, effect)
    return next(session, {
        waiting: session.waiting.slice(1),
        repeats: session.repeats.concat(missed ? [id] : []),
        firstTime: session.firstTime + (missed ? 0 : 1)
    }, effect)
}

export function dropped(session, effect) {
    const id = current(session)
    return next(session, {
        waiting: session.waiting.filter(known => known !== id),
        repeats: session.repeats.filter(known => known !== id),
        total: session.total - (repeating(session) ? 0 : 1)
    }, effect)
}

export function undone(session) {
    const last = session.past[session.past.length - 1]
    return Object.assign({}, last.before, { past: session.past.slice(0, -1) })
}

export function forecast(cards, today, days) {
    const counts = Array(days).fill(0)
    for (const card of cards) {
        const at = Math.max(card.skipped === today ? 1 : 0, between(today, card.due))
        if (at < days)
            counts[at]++
    }
    return counts
}

export function recall(answers, today, days) {
    const seen = new Set()
    const counted = answers.filter(answer => {
        const key = answer.card + answer.day
        if (answer.repeat || seen.has(key) || between(answer.day, today) >= days)
            return false
        seen.add(key)
        return true
    })
    return { count: counted.length, share: counted.length ? counted.filter(answer => answer.grade > again).length / counted.length : 0 }
}

export function mostMissed(cards, count) {
    return cards.filter(card => card.lapses > 0).sort((a, b) => b.lapses - a.lapses || a.due.localeCompare(b.due)).slice(0, count)
}

export function folded(text) {
    return text.replace(/\\(?:mathrm|text|mathbf|operatorname)\s*/g, "").replace(/[$\\{}_^]/g, "")
               .normalize("NFKD").replace(/[\u0300-\u036f\u0610-\u061a\u064b-\u065f\u0670\u0640]/g, "")
               .replace(/[\u0671]/g, "\u0627").replace(/\u0649/g, "\u064a").replace(/\u0629/g, "\u0647")
               .replace(/\s+/g, " ").trim().toLowerCase()
}
