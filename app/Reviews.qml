pragma Singleton

import QtQuick
import "fsrs.mjs" as Fsrs

QtObject {
    id: reviews

    readonly property int dailyLimit: 20
    property var cards: []
    property var covered: []
    property var runs: ({})
    property string today: dayOf(new Date())

    property Timer clock: Timer {
        running: true
        repeat: true
        interval: 60000
        onTriggered: reviews.today = reviews.dayOf(new Date())
    }

    Component.onCompleted: {
        const saved = ChatStore.loadCards()
        cards = saved.cards ?? []
        covered = saved.covered ?? []
        runs = saved.runs ?? {}
    }

    function save() {
        ChatStore.saveCards(JSON.stringify({ cards, covered, runs }))
    }

    function dayOf(date) {
        const two = n => String(n).padStart(2, "0")
        return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`
    }

    function dateOf(day) {
        const [year, month, date] = day.split("-").map(Number)
        return new Date(year, month - 1, date)
    }

    function after(day, days) {
        const date = dateOf(day)
        date.setDate(date.getDate() + days)
        return dayOf(date)
    }

    function between(from, to) {
        return Math.round((dateOf(to) - dateOf(from)) / 86400000)
    }

    function keep(proposed, chat, subject) {
        const memory = Fsrs.learned()
        const now = new Date().toISOString()
        const made = proposed.map(card => Object.assign({
            id: ChatStore.newId(),
            subject,
            chat: card.lesson || chat,
            concept: card.concept,
            front: card.front,
            back: card.back
        }, card.versions?.length ? { versions: card.versions } : {}, {
            created: now,
            last: today,
            due: after(today, Fsrs.interval(memory.stability)),
            stability: memory.stability,
            difficulty: memory.difficulty,
            reps: 0,
            lapses: 0
        }))
        cards = cards.concat(made)
        if (runs[chat]) {
            covered = covered.concat(runs[chat].filter(id => !covered.includes(id)))
            const left = Object.assign({}, runs)
            delete left[chat]
            runs = left
        }
        save()
        return made.length
    }

    function asked(chat, lessons) {
        runs = Object.assign({}, runs, { [chat]: lessons })
        save()
    }

    function due(subject) {
        return cards.filter(card => (!subject || card.subject === subject) && card.due <= today)
                    .sort((a, b) => a.due.localeCompare(b.due) || a.created.localeCompare(b.created))
    }

    function doneToday() {
        return cards.filter(card => card.reviewed === today).length
    }

    function queue(subject) {
        return due(subject).slice(0, Math.max(0, dailyLimit - doneToday()))
    }

    function grade(id, knew) {
        let days = 0
        cards = cards.map(card => {
            if (card.id !== id)
                return card
            const memory = Fsrs.review(card, between(card.last, today), knew)
            days = Fsrs.interval(memory.stability)
            return Object.assign({}, card, memory, {
                last: today,
                reviewed: today,
                due: after(today, days),
                reps: card.reps + 1,
                lapses: card.lapses + (knew ? 0 : 1)
            })
        })
        save()
        return days
    }

    function face(card) {
        const all = [{ front: card.front, back: card.back }].concat(card.versions ?? [])
        return all[card.reps % all.length]
    }

    function fadingStars() {
        return cards.filter(card => card.due <= today).reduce((all, card) => Object.assign(all, { [`${card.chat}\n${Sky.key(card.concept)}`]: true }), {})
    }

    function carded(chat) {
        return covered.includes(chat) || cards.some(card => card.chat === chat)
    }
}
