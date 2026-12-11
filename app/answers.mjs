const UNSIGNED = String.raw`(?:\d+(?:\.\d*)?|\.\d+)`
const NUMBER = `[+-]?${UNSIGNED}`
const PLAIN_NUMBER = new RegExp(`^${NUMBER}(?:e[+-]?\\d+)?$`, "i")
const FRACTION = new RegExp(`^(${NUMBER})/(${UNSIGNED})$`)
const POWER_OF_TEN = new RegExp(`^(?:(${NUMBER})[×x*·])?10\\^[({]?([+-]?\\d+)[)}]?$`, "i")
const SUPERSCRIPT = "⁰¹²³⁴⁵⁶⁷⁸⁹"

const finite = n => (Number.isFinite(n) ? n : NaN)

function western(text) {
    return text
        .replace(/[\u200e\u200f\u061c\u202a-\u202e\u2066-\u2069]/g, "")
        .replace(/[٠-٩]/g, d => d.charCodeAt(0) - 0x660)
        .replace(/[۰-۹]/g, d => d.charCodeAt(0) - 0x6f0)
        .replace(/٫/g, ".")
        .replace(/٬/g, "")
}

function commaDecimal(text) {
    return /^[^.,]*,[^.,]*$/.test(text) ? text.replace(",", ".") : text
}

export function parseNumber(value) {
    if (typeof value === "number")
        return finite(value)
    if (typeof value !== "string")
        return NaN
    const s = commaDecimal(western(value).trim())
        .replace(/−/g, "-")
        .replace(/[⁰¹²³⁴-⁹⁺⁻]+/g, run => "^" + [...run].map(c => (c === "⁻" ? "-" : c === "⁺" ? "+" : SUPERSCRIPT.indexOf(c))).join(""))
        .replace(/\s*([×x*·^/])\s*/gi, "$1")
    if (PLAIN_NUMBER.test(s))
        return finite(Number(s))
    const fraction = FRACTION.exec(s)
    if (fraction)
        return finite(Number(fraction[1]) / Number(fraction[2]))
    const power = POWER_OF_TEN.exec(s)
    return power ? finite(Number(`${power[1] ?? "1"}e${power[2]}`)) : NaN
}

export function withinTolerance(n, target, exercise) {
    const size = Math.abs(target)
    const slack = exercise.relTolerance ? exercise.relTolerance * size : Math.max(exercise.tolerance, 1e-9)
    return Math.abs(n - target) <= Math.max(slack, size * 1e-12)
}

function withoutUnit(text, unit) {
    const trimmed = text.trim()
    return unit && trimmed.endsWith(unit) ? trimmed.slice(0, -unit.length) : trimmed
}

export function checkNumber(text, exercise) {
    const n = parseNumber(withoutUnit(text, exercise.unit))
    if (Number.isNaN(n))
        return { verdict: "unreadable", why: "" }
    if (exercise.answers.some(answer => withinTolerance(n, answer, exercise)))
        return { verdict: "right", why: "" }
    const known = (exercise.wrong ?? []).find(wrong => wrong.value !== undefined && withinTolerance(n, wrong.value, exercise))
    return { verdict: "wrong", why: known?.why ?? "" }
}

export function hashText(text) {
    let h = 0
    for (let i = 0; i < text.length; i++)
        h = (Math.imul(31, h) + text.charCodeAt(i)) | 0
    return h >>> 0
}

export function seededShuffle(items, seed) {
    let s = seed || 1
    const random = () => {
        s = (s + 0x6d2b79f5) | 0
        let t = Math.imul(s ^ (s >>> 15), 1 | s)
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
    const out = [...items]
    for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1))
        const kept = out[i]
        out[i] = out[j]
        out[j] = kept
    }
    return out
}

export function shuffledOrder(n, seed) {
    const order = seededShuffle(Array.from({ length: n }, (_, i) => i), seed)
    if (n > 1 && order.every((v, i) => v === i))
        order.push(order.shift())
    return order
}

export const flatten = lists => [].concat(...lists)

const same = (a, b) => typeof a === "string" && typeof b === "string" && a.trim() === b.trim()

export const matchRights = ex => [...ex.pairs.map(pair => pair.right), ...(ex.decoys ?? [])]
export const orderBank = ex => [...ex.items, ...(ex.decoys ?? [])]
export const sortItems = ex => flatten(ex.bins.map((bin, at) => bin.items.map(text => ({ text, bin: at }))))
export const tableBlanks = ex => flatten(ex.rows).filter(cell => cell.blank)
export const buildLabel = (ex, id) => ex.bank.find(token => token.id === id)?.label ?? id
export const buildTemplate = ex => ex.template ?? Array.from({ length: ex.slots }, () => ({ slot: true }))
export const markUnits = ex => flatten(ex.lines.map(line => line.filter(segment => segment.unit !== undefined)))

export function markGroups(line) {
    const groups = [[]]
    for (const segment of line) {
        if (segment.unit !== undefined) {
            groups[groups.length - 1].push(segment)
            continue
        }
        for (const part of segment.text.split(/(\s+)/)) {
            if (/^\s+$/.test(part))
                groups.push([])
            else if (part)
                groups[groups.length - 1].push({ text: part })
        }
    }
    return groups.filter(group => group.length)
}

export function inTarget(target, point) {
    if (target.kind === "circle")
        return Math.hypot(point[0] - target.x, point[1] - target.y) <= target.r
    return point[0] >= target.x && point[0] <= target.x + target.w && point[1] >= target.y && point[1] <= target.y + target.h
}

export const targetCentre = target => (target.kind === "circle" ? [target.x, target.y] : [target.x + target.w / 2, target.y + target.h / 2])

export function trayOrder(ex) {
    switch (ex.kind) {
    case "match":
        return seededShuffle(matchRights(ex).map((_, i) => i), hashText(ex.pairs.map(pair => pair.left).join("|")))
    case "order":
        return shuffledOrder(orderBank(ex).length, hashText(ex.items.join("|")))
    case "sort":
        return seededShuffle(sortItems(ex).map((_, i) => i), hashText(sortItems(ex).map(item => item.text).join("|")))
    case "build":
        return shuffledOrder(ex.bank.length, hashText(ex.bank.map(token => token.id).join("|")))
    }
    return []
}

export function emptyPlacement(ex) {
    switch (ex.kind) {
    case "match":
        return ex.pairs.map(() => null)
    case "sort":
        return sortItems(ex).map(() => null)
    case "build":
        return Array.from({ length: ex.slots }, () => null)
    case "table":
        return tableBlanks(ex).map(() => "")
    }
    return []
}

export const toggledUnit = (v, unit) => (v.includes(unit) ? v.filter(u => u !== unit) : v.concat([unit]).sort((a, b) => a - b))

export function solution(ex) {
    switch (ex.kind) {
    case "match":
        return ex.pairs.map((_, i) => i)
    case "order":
        return ex.items.map((_, i) => i)
    case "sort":
        return sortItems(ex).map(item => item.bin)
    case "build":
        return [...ex.answers[0]]
    case "table":
        return tableBlanks(ex).map(blank => String(blank.answer))
    case "hotspot":
        return targetCentre(ex.target)
    case "mark":
        return [...ex.right]
    }
    return []
}

export const blankHit = (ex, typed, target) => Math.abs(parseNumber(typed) - target) <= ex.tolerance

export function placementDone(ex, v) {
    switch (ex.kind) {
    case "order":
        return v.length === ex.items.length
    case "table":
        return v.every(typed => !Number.isNaN(parseNumber(typed)))
    case "hotspot":
        return v.length === 2
    case "mark":
        return v.length > 0
    }
    return v.every(placed => placed !== null)
}

function closestAnswer(ex, v) {
    const hits = answer => answer.filter((id, i) => id === v[i]).length
    return ex.answers.reduce((best, answer) => (hits(answer) > hits(best) ? answer : best))
}

export function misplaced(ex, v) {
    switch (ex.kind) {
    case "match":
        return ex.pairs.map((pair, i) => v[i] !== null && !same(matchRights(ex)[v[i]], pair.right))
    case "order":
        return v.map((at, i) => orderBank(ex)[at] !== ex.items[i])
    case "sort":
        return sortItems(ex).map((item, i) => v[i] !== null && v[i] !== item.bin)
    case "build": {
        const closest = closestAnswer(ex, v)
        return v.map((id, i) => id !== null && id !== closest[i])
    }
    case "table":
        return tableBlanks(ex).map((blank, i) => !blankHit(ex, v[i], blank.answer))
    case "hotspot":
        return [v.length === 2 && !inTarget(ex.target, v)]
    case "mark":
        return markUnits(ex).map(segment => v.includes(segment.unit) && !ex.right.includes(segment.unit))
    }
    return []
}

export function placedRight(ex, v) {
    if (!placementDone(ex, v))
        return false
    if (ex.kind === "build")
        return ex.answers.some(answer => answer.length === v.length && answer.every((id, i) => id === v[i]))
    if (ex.kind === "mark")
        return v.length === ex.right.length && ex.right.every(unit => v.includes(unit))
    return !misplaced(ex, v).some(Boolean)
}

export function placedWhys(ex, v) {
    switch (ex.kind) {
    case "match":
        return (ex.misses ?? []).filter(miss => ex.pairs.some((pair, i) => pair.left === miss.left && same(matchRights(ex)[v[i]], miss.right))).map(miss => miss.why)
    case "build":
        return (ex.misses ?? []).filter(miss => v.includes(miss.token)).map(miss => miss.why)
    case "table":
        return flatten(tableBlanks(ex).map((blank, i) => (blank.wrong ?? []).find(line => line.why && blankHit(ex, v[i], line.value))?.why ?? []))
    case "hotspot":
        return ex.miss && misplaced(ex, v)[0] ? [ex.miss] : []
    case "mark":
        return (ex.misses ?? []).filter(miss => miss.units.some(unit => v.includes(unit))).map(miss => miss.why)
    }
    return []
}

const marked = (text, off) => (off ? `${text} ✗` : text)

function cellName(ex, row, column) {
    if (ex.vector)
        return ex.vector === "ijk" ? "ijk"[column] : `component ${column + 1}`
    const rowName = ex.rowLabels?.[row] ?? `row ${row + 1}`
    const columnName = ex.header?.[column] ?? `column ${column + 1}`
    return `${rowName}, ${columnName}`
}

export function describePlacement(ex, v) {
    const off = misplaced(ex, v)
    switch (ex.kind) {
    case "match":
        return ex.pairs.map((pair, i) => marked(`${pair.left} → ${v[i] === null ? "nothing" : matchRights(ex)[v[i]]}`, off[i])).join("; ")
    case "order":
        return v.map((at, i) => marked(`${i + 1}. ${orderBank(ex)[at]}`, off[i])).join("; ")
    case "sort":
        return ex.bins.map((bin, at) => `${bin.label}: ${flatten(sortItems(ex).map((item, i) => (v[i] === at ? [marked(item.text, off[i])] : []))).join(", ") || "nothing"}`).join("; ")
    case "build": {
        let slot = -1
        return buildTemplate(ex).map(part => {
            if (!part.slot)
                return part.text
            slot += 1
            return `[${v[slot] === null ? "" : marked(buildLabel(ex, v[slot]), off[slot])}]`
        }).join(ex.template ? "" : " ")
    }
    case "table": {
        const names = flatten(ex.rows.map((row, r) => flatten(row.map((cell, c) => (cell.blank ? [cellName(ex, r, c)] : [])))))
        return names.map((name, i) => marked(`${name}: ${v[i]}`, off[i])).join("; ")
    }
    case "hotspot":
        return marked(`tapped (${v.map(n => Math.round(n * 100) / 100).join(", ")})`, off[0])
    case "mark": {
        const text = unit => markUnits(ex)[unit].text
        if (ex.by === "line")
            return v.map(unit => marked(`line ${unit + 1}: ${text(unit)}`, off[unit])).join("; ")
        const missed = ex.right.filter(unit => !v.includes(unit)).map(text)
        return [`tapped: ${v.map(unit => marked(text(unit), off[unit])).join(", ")}`, ...(missed.length ? [`not found: ${missed.join(", ")}`] : [])].join("; ")
    }
    }
    return ""
}
