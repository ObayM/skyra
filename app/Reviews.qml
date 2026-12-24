pragma Singleton

import QtQuick
import "reviews.mjs" as Rules

QtObject {
    id: reviews

    property int dailyLimit: 20
    property var subjects: ({})
    property var cards: []
    property var answers: []
    property var covered: []
    property var runs: ({})
    property string today: Rules.dayOf(new Date())
    readonly property int dueCount: queue("all").length

    property Timer clock: Timer {
        running: true
        repeat: true
        interval: 60000
        onTriggered: reviews.today = Rules.dayOf(new Date())
    }

    property Connections store: Connections {
        target: ChatStore

        function onArrived(what) {
            if (what.cards)
                reviews.load()
        }
    }

    Component.onCompleted: load()

    function load() {
        const saved = ChatStore.loadCards()
        answers = ChatStore.loadReviews()
        const byCard = new Map()
        for (const answer of answers)
            byCard.has(answer.card) ? byCard.get(answer.card).push(answer) : byCard.set(answer.card, [answer])
        cards = (saved.cards ?? []).map(card => Rules.replayed(Rules.adopted(card), byCard.get(card.id) ?? []))
        covered = saved.covered ?? []
        runs = saved.runs ?? {}
        if ((saved.cards ?? []).some(card => !card.start || card.last === undefined))
            save()
    }

    function save() {
        ChatStore.saveCards(JSON.stringify({ cards, covered, runs }))
    }

    function cardOf(id) {
        return cards.find(card => card.id === id) ?? null
    }

    function inDeck(deck) {
        return deck === "all" ? null : card => deckOf(card) === deck
    }

    function inside(deck) {
        return deck === "all" ? cards : cards.filter(inDeck(deck))
    }

    function deckOf(card) {
        return subjects[card.subject] ? card.subject : "free"
    }

    function add(card) {
        const made = Rules.made(card, ChatStore.newId(), new Date())
        cards = cards.concat([made])
        save()
        return made.id
    }

    function change(id, fields) {
        cards = cards.map(card => card.id === id ? Object.assign({}, card, fields) : card)
        save()
    }

    function remove(id) {
        const removed = { card: cardOf(id), at: cards.findIndex(card => card.id === id) }
        cards = cards.filter(card => card.id !== id)
        save()
        return removed
    }

    function restore(removed) {
        cards = cards.slice(0, removed.at).concat([removed.card], cards.slice(removed.at))
        save()
    }

    function keep(proposed, chat, subject) {
        const now = new Date()
        cards = cards.concat(proposed.map(card => {
            const kept = Object.assign({}, card, { subject, chat: card.lesson || chat })
            delete kept.lesson
            return Rules.made(kept, ChatStore.newId(), now)
        }))
        if (runs[chat]) {
            covered = covered.concat(runs[chat].filter(id => !covered.includes(id)))
            const left = Object.assign({}, runs)
            delete left[chat]
            runs = left
        }
        save()
        return proposed.length
    }

    function asked(chat, lessons) {
        runs = Object.assign({}, runs, { [chat]: lessons })
        save()
    }

    function due(deck) {
        return Rules.due(cards, today, inDeck(deck))
    }

    function queue(deck) {
        return due(deck).slice(0, Math.max(0, dailyLimit - Rules.reviewedOn(cards, today)))
    }

    function replay(id) {
        cards = cards.map(card => card.id === id ? Rules.replayed(card, answers) : card)
        save()
    }

    function grade(id, grade, days, repeat) {
        const answer = Object.assign({ id: ChatStore.newId(), card: id, at: new Date().toISOString(), day: today, grade, days }, repeat ? { repeat: true } : {})
        answers = answers.concat([answer])
        ChatStore.appendReview(answer)
        replay(id)
        return answer.id
    }

    function ungrade(answerId) {
        const answer = answers.find(known => known.id === answerId)
        answers = answers.filter(known => known !== answer)
        ChatStore.appendReview({ undo: answerId })
        replay(answer.card)
    }

    function wait(days) {
        if (days === 1)
            return qsTr("tomorrow")
        if (days < 31)
            return qsTr("%n days", "", days)
        if (days < 365)
            return qsTr("%n months", "", Math.round(days / 30.4))
        return qsTr("%n years", "", Math.round(days / 365))
    }

    function when(card) {
        if (Rules.isDue(card, today))
            return qsTr("due today")
        const days = Math.max(1, Rules.between(today, card.due))
        return days === 1 ? qsTr("tomorrow") : qsTr("in %1").arg(wait(days))
    }

    function fadingStars() {
        return cards.filter(card => Rules.isDue(card, today)).reduce((all, card) => Object.assign(all, { [`${card.chat}\n${Sky.key(card.concept)}`]: true }), {})
    }

    function carded(chat) {
        return covered.includes(chat) || cards.some(card => card.chat === chat)
    }
}
