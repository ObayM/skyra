pragma Singleton

import QtQuick
import "recall.mjs" as Recall

QtObject {
    id: sky

    readonly property real areaWidth: 252
    readonly property real areaHeight: 92

    property var stars: ChatStore.loadStars()
    readonly property var index: buildIndex(stars)
    property string landing
    property string fresh

    property Connections store: Connections {
        target: ChatStore

        function onArrived(what) {
            if (what.stars)
                sky.stars = ChatStore.loadStars()
        }
    }

    signal flying(string skill, Item from)
    signal landed(string skill)

    function key(skill) {
        return skill.trim().toLowerCase().replace(/\s+/g, " ")
    }

    function buildIndex(list) {
        const all = new Set()
        const byLesson = new Map()
        for (const star of list) {
            const k = key(star.skill)
            all.add(k)
            const id = lessonOf(star)
            let bucket = byLesson.get(id)
            if (!bucket) {
                bucket = { skills: new Set(), held: new Set(), stars: [] }
                byLesson.set(id, bucket)
            }
            bucket.skills.add(k)
            if (star.held)
                bucket.held.add(k)
            bucket.stars.push(star)
        }
        return { all, byLesson }
    }

    function has(skill) {
        return index.all.has(key(skill))
    }

    function hasStars(chat) {
        return index.byLesson.has(chat)
    }

    function starsFor(chat) {
        return index.byLesson.get(chat)?.stars ?? []
    }

    function earned(chat, skill) {
        return index.byLesson.get(chat)?.skills.has(key(skill)) ?? false
    }

    function held(chat, skill) {
        return index.byLesson.get(chat)?.held.has(key(skill)) ?? false
    }

    function lit(chat, skill) {
        const wanted = key(skill)
        return wanted !== key(landing) && (index.byLesson.get(chat)?.skills.has(wanted) ?? false)
    }

    function concepts(plan) {
        return plan ? plan.concepts.filter(concept => !concept.dropped).map(concept => concept.name) : []
    }

    function inPlan(plan, skill) {
        const wanted = key(skill)
        return concepts(plan).find(name => key(name) === wanted) ?? ""
    }

    function complete(chat, plan) {
        const bucket = index.byLesson.get(chat)?.skills
        if (!bucket)
            return concepts(plan).length === 0
        return concepts(plan).every(name => bucket.has(key(name)))
    }

    function progress(chat, plan) {
        const names = concepts(plan)
        if (!names.length) {
            const list = starsFor(chat)
            if (!landing)
                return { lit: list.length, total: 0 }
            let n = 0
            for (const star of list)
                if (star.skill !== landing)
                    n++
            return { lit: n, total: 0 }
        }
        const bucket = index.byLesson.get(chat)?.skills
        if (!bucket)
            return { lit: 0, total: names.length }
        const landingKey = landing ? key(landing) : ""
        let n = 0
        for (const name of names) {
            const k = key(name)
            if (k !== landingKey && bucket.has(k))
                n++
        }
        return { lit: n, total: names.length }
    }

    function constellationOf(chat) {
        return chat
    }

    function lessonOf(star) {
        return star.chat || star.sky.replace(/^free:/, "")
    }

    function count(test) {
        return stars.filter(star => star.skill !== landing && test(star)).length
    }

    function light(skill, chat, subject, from) {
        stars = stars.concat([{ skill, sky: constellationOf(chat), chat, subject, at: new Date().toISOString() }])
        ChatStore.saveStars(stars)
        landing = skill
        flying(skill, from)
    }

    function hold(skill, subject) {
        const lessons = ChatStore.list().filter(chat => chat.subject === subject).map(chat => chat.chatId)
        const found = Recall.heldStars(stars, skill, lessons, new Date())
        if (!found.length)
            return
        stars = stars.map(star => found.find(other => lessonOf(other) === lessonOf(star) && other.skill === star.skill) ?? star)
        ChatStore.saveStars(stars)
    }

    function land(skill) {
        if (landing !== skill)
            return
        landing = ""
        fresh = skill
        landed(skill)
    }

    function hash(text) {
        let h = 2166136261
        for (let i = 0; i < text.length; i++) {
            h ^= text.charCodeAt(i)
            h = Math.imul(h, 16777619)
        }
        return h >>> 0
    }

    function random(seed) {
        let a = seed
        return () => {
            a = (a + 0x6d2b79f5) | 0
            let t = Math.imul(a ^ (a >>> 15), 1 | a)
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296
        }
    }

    function fits(x, y, placed, gap) {
        if (x < 0 || y < 0 || x > areaWidth || y > areaHeight)
            return false
        if ((x < 90 && y < 36) || (x > 218 && y < 38))
            return false
        return placed.every(p => Math.hypot(p.x - x, p.y - y) >= gap)
    }

    function room(x, y, placed) {
        return placed.reduce((least, p) => Math.min(least, Math.hypot(p.x - x, p.y - y)), 60)
    }

    function turnsBack(placed, x, y) {
        const last = placed[placed.length - 1], before = placed[placed.length - 2]
        if (!before)
            return false
        const ax = last.x - before.x, ay = last.y - before.y, bx = x - last.x, by = y - last.y
        return (ax * bx + ay * by) / Math.hypot(ax, ay) / Math.hypot(bx, by) < -0.3
    }

    function crosses(from, x, y, placed) {
        const side = (a, b, c) => Math.sign((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x))
        const to = { x, y }
        for (let i = 1; i < placed.length - 1; i++) {
            const a = placed[i - 1], b = placed[i]
            if (side(from, to, a) !== side(from, to, b) && side(a, b, from) !== side(a, b, to))
                return true
        }
        return false
    }

    function spot(next, placed) {
        const last = placed[placed.length - 1]
        if (!last)
            return { x: 10 + next() * 70, y: 50 + next() * 38 }
        let best = null
        for (let i = 0; i < 24; i++) {
            const angle = next() * 2 * Math.PI
            const reach = 26 + next() * 30
            const x = last.x + Math.cos(angle) * reach
            const y = last.y + Math.sin(angle) * reach * 0.7
            const space = room(x, y, placed)
            if (fits(x, y, placed, 16) && !turnsBack(placed, x, y) && !crosses(last, x, y, placed) && (!best || space > best.space))
                best = { x, y, space }
        }
        for (let i = 0; !best && i < 2; i++) {
            for (let k = 0; k < 120; k++) {
                const x = next() * areaWidth
                const y = next() * areaHeight
                const reach = Math.hypot(x - last.x, y - last.y)
                if (fits(x, y, placed, i ? 8 : 16) && (i || !crosses(last, x, y, placed)) && (!best || reach < best.reach))
                    best = { x, y, reach }
            }
        }
        return best ?? { x: next() * areaWidth, y: 40 + next() * (areaHeight - 40) }
    }

    function layout(constellation, plan) {
        if (!plan)
            return shape(starsFor(constellation).map(star => star.skill)).map(star => Object.assign(star, { planned: false }))
        return planShape(plan).map(star => Object.assign(star, { planned: !lit(constellation, star.skill) }))
    }

    function planShape(plan) {
        return shape(plan.concepts.map(concept => concept.name)).filter((_, i) => !plan.concepts[i].dropped)
    }

    function shape(skills) {
        const placed = []
        for (const skill of skills) {
            const next = random(hash(key(skill)))
            const kindRoll = next()
            const at = spot(next, placed)
            placed.push({ skill, x: at.x, y: at.y, kind: kindRoll < 0.12 ? 3 : kindRoll < 0.5 ? 2 : 1 })
        }
        return placed.map(p => ({ skill: p.skill, u: p.x / areaWidth, v: p.y / areaHeight, kind: p.kind }))
    }
}
