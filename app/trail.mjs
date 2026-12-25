const starReach = 11

function seeded(text) {
    let seed = [...text].reduce((sum, char) => (Math.imul(sum, 31) + char.codePointAt(0)) >>> 0, 7)
    return () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32)
}

export function chaptersOf(lessons) {
    const chapters = []
    for (const lesson of lessons) {
        const unit = lesson.unit ?? ""
        if (chapters[chapters.length - 1]?.name !== unit)
            chapters.push({ name: unit, lessons: [] })
        chapters[chapters.length - 1].lessons.push(lesson)
    }
    return chapters
}

export function placeStars(id, lessons, { width, height, size, flipped = false }) {
    const chapters = chaptersOf(lessons)
    if (!chapters.length || width <= 2 * size)
        return []
    const random = seeded(id)
    const gap = 0.9
    const step = (width - 2 * size) / Math.max(1, lessons.length - 1 + (chapters.length - 1) * gap)
    const reach = height - 2 * size
    const swing = Math.min(reach * 0.62, step * 1.7)
    let at = 0
    let y = height * (0.35 + random() * 0.3)
    return [].concat(...chapters.map(({ lessons }, chapter) => {
        const points = lessons.map(lesson => {
            const lean = (0.5 - (y - size) / reach) * swing * 0.9
            y += lean + (random() - 0.5) * 2 * swing
            y = y < size ? 2 * size - y : y > height - size ? 2 * (height - size) - y : y
            const x = Math.min(width - size, Math.max(size, size + at++ * step + (random() - 0.5) * step * 0.34))
            return { lesson, chapter, x: flipped ? width - x : x, y }
        })
        at += gap
        return points
    }))
}

const spot = value => value.toFixed(2)
const dot = ({ x, y }, r) => `M${spot(x - r)} ${spot(y)}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`

function star({ x, y }, reach) {
    const k = reach / starReach
    const at = (dx, dy) => `${spot(x + dx * k)} ${spot(y + dy * k)}`
    const curve = (a, b, c, d, e, f) => `C${at(a, b)} ${at(c, d)} ${at(e, f)}`
    return `M${at(0, -11)}${curve(1, -4, 4, -1, 11, 0)}${curve(4, 1, 1, 4, 0, 11)}${curve(-1, 4, -4, 1, -11, 0)}${curve(-4, -1, -1, -4, 0, -11)}z`
}

export function drawStars(points, size) {
    const paths = { lines: "", litLines: "", stars: "", litStars: "" }
    points.forEach((point, at) => {
        const before = points[at - 1]
        const { done, practice } = point.lesson
        if (before?.chapter === point.chapter)
            paths[done && before.lesson.done ? "litLines" : "lines"] += `M${spot(before.x)} ${spot(before.y)}L${spot(point.x)} ${spot(point.y)}`
        if (done)
            paths.litStars += star(point, size * 0.69)
        else
            paths.stars += practice ? star(point, size * 0.52) : dot(point, size / 5.5)
    })
    return paths
}

export function nearest(points, x, y, reach) {
    let found = null
    let best = reach
    for (const point of points) {
        const away = Math.hypot(point.x - x, point.y - y)
        if (away < best) {
            best = away
            found = point
        }
    }
    return found
}

export function nextLesson(lessons) {
    const last = lessons.reduce((found, lesson, at) => lesson.done || lesson.begun ? at : found, -1)
    if (last >= 0 && !lessons[last].done)
        return lessons[last]
    return lessons.slice(last + 1).find(lesson => !lesson.done) ?? lessons.find(lesson => !lesson.done) ?? null
}
