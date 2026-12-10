const subjects = [
    {
        id: "sample-calculus", name: "Calculus", from: "2026-01-08", every: 38,
        lessons: ["Limits and continuity", "The derivative as a rate", "The chain rule", "Implicit differentiation", "Related rates",
                  "Optimization", "The definite integral", "Substitution", "Area between curves"],
        extras: 3
    },
    {
        id: "sample-physics", name: "الفيزياء", from: "2026-02-20", every: 28,
        lessons: ["قوانين نيوتن للحركة", "الشغل والطاقة", "كمية الحركة", "الحركة الدائرية", "الجاذبية", "الموجات", "الصوت", "انعكاس الضوء"],
        paused: 5,
        extras: 4
    },
    {
        id: "sample-chemistry", name: "Organic chemistry", from: "2026-05-14", every: 30,
        lessons: ["Naming alkanes", "Isomers", "Functional groups", "Alkenes and addition", "Alcohols", "Esters"],
        extras: 2
    },
    {
        id: "sample-history", name: "World history", from: "2026-07-30", every: 22,
        lessons: ["The Silk Road", "The printing press", "The French Revolution", "The Industrial Revolution"],
        extras: 3
    }
]

const free = ["Why the sky is blue", "How vaccines work", "Compound interest", "How soap removes grease"]

function random(seed) {
    let a = seed
    return () => {
        a = (a + 0x6d2b79f5) | 0
        let t = Math.imul(a ^ (a >>> 15), 1 | a)
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
}

function day(from, days) {
    return new Date(Date.parse(from) + days * 86400000).toISOString()
}

function stars(title, total, lit) {
    return Array.from({ length: total }, (_, i) => ({ skill: `${title} ${i + 1}`, planned: i >= lit }))
}

export function sampleSky() {
    const next = random(20261210)
    const groups = subjects.map(subject => ({
        id: subject.id,
        name: subject.name,
        lessons: subject.lessons.map((title, i) => {
            const total = 6 + Math.floor(next() * 6)
            const open = i === subject.lessons.length - 1 || i === subject.paused
            const started = day(subject.from, i * subject.every + Math.floor(next() * 6))
            return {
                id: `${subject.id}-${i}`,
                title,
                started,
                updated: day(started, open ? 9 : 4),
                stars: stars(title, total, open ? Math.max(1, Math.floor(total * (0.3 + next() * 0.3))) : total)
            }
        }),
        extras: Array.from({ length: subject.extras }, (_, i) => ({ skill: `${subject.name} extra ${i + 1}` }))
    }))
    groups.push({
        id: "",
        name: "Free study",
        lessons: free.map((title, i) => {
            const started = day("2026-01-20", i * 92 + Math.floor(next() * 20))
            return { id: `sample-free-${i}`, title, started, updated: started, stars: stars(title, 1 + Math.floor(next() * 4), 9) }
        }),
        extras: []
    })
    const lessons = [].concat(...groups.map(group => group.lessons))
    const last = lessons.reduce((a, b) => b.updated > a.updated ? b : a)
    const order = group => group.lessons.reduce((latest, lesson) => lesson.updated > latest ? lesson.updated : latest, "")
    return { groups: groups.filter(group => group.id).sort((a, b) => order(b).localeCompare(order(a))).concat(groups.filter(group => !group.id)), last: last.id }
}
