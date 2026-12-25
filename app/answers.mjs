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
export const isWordBlank = blank => blank.answerText !== undefined
export const blankAnswer = blank => (isWordBlank(blank) ? blank.answerText : blank.answer)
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

export const placeChips = ex => [...ex.pins.map(pin => pin.text), ...(ex.decoys ?? [])]
export const spotCentre = pin => [pin.x + (pin.w ?? 0) / 2, pin.y + (pin.h ?? 0) / 2]
const lastOf = list => list[list.length - 1]
export const movesAt = (ex, v) => {
    const at = ex.steps.findIndex((step, i) => lastOf(v[i] ?? []) !== step.correct)
    return at < 0 ? ex.steps.length : at
}
export const wrongPicks = (ex, v) => (ex.steps ? flatten(ex.steps.map((step, i) => (step.options ? (v[i] ?? []).filter(pick => pick !== step.correct) : []))).length : tracePath(ex.path, v).misses)

export const isExample = ex => ex.kind === "worked" && !ex.steps.some(step => step.options)
export const workedAt = (ex, v) => {
    const at = ex.steps.findIndex((step, i) => (step.options ? lastOf(v[i] ?? []) !== step.correct : !(v[i] ?? []).length))
    return at < 0 ? ex.steps.length : at
}

function showGiven(ex, v) {
    const at = workedAt(ex, v)
    if (at === ex.steps.length || ex.steps[at].options)
        return v
    return showGiven(ex, v.map((picks, i) => (i === at ? [0] : picks)))
}

export function workedStep(ex, v, pick = 0) {
    const at = workedAt(ex, v)
    const next = v.map((picks, i) => (i === at ? picks.concat([pick]) : picks))
    return isExample(ex) ? next : showGiven(ex, next)
}

export function tracePath(path, taps) {
    let reached = 0
    let misses = 0
    let lastMissed = false
    for (const tap of taps) {
        if (reached === path.length)
            break
        lastMissed = !inTarget(path[reached], tap)
        if (lastMissed)
            misses++
        else
            reached++
    }
    return { reached, misses, lastMissed, done: reached === path.length }
}

export function movesSceneSet(ex, v, initial) {
    const keys = []
    for (const step of ex.steps)
        for (const option of step.options)
            for (const key of Object.keys(option.set ?? {}))
                if (!keys.includes(key))
                    keys.push(key)
    if (!keys.length)
        return null
    const out = {}
    for (const key of keys)
        out[key] = initial[key]
    for (let i = 0; i < ex.steps.length; i++) {
        const last = lastOf(v[i] ?? [])
        if (last === undefined)
            break
        Object.assign(out, ex.steps[i].options[last]?.set)
        if (last !== ex.steps[i].correct)
            break
    }
    return out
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
    case "place":
        return seededShuffle(placeChips(ex), hashText(ex.pins.map(pin => pin.text).join("|")))
    case "worked":
        return ex.steps.map(step => (step.options ? shuffledOrder(step.options.length, hashText(step.options.map(option => option.tex).join("|"))) : []))
    case "moves":
        return ex.steps.map(step => shuffledOrder(step.options.length, hashText(step.result + step.options.map(option => option.text).join("|"))))
    }
    return []
}

const near = (v, g) => typeof v === "number" && Math.abs(v - g) <= 1e-6 * Math.max(1, Math.abs(g))
const meets = (v, g) => (Array.isArray(g) ? typeof v === "number" && v >= g[0] && v <= g[1] : typeof g === "boolean" ? v === g : near(v, g))

export const holds = (cond, v) => Object.keys(cond).every(name => meets(v[name], cond[name]))

export function reachValues(values) {
    const out = Object.assign({}, values)
    if ("#step" in out) {
        out.step = out["#step"] + 1
        delete out["#step"]
    }
    return out
}

export function sceneValues(v) {
    const out = Object.assign({}, v)
    if ("step" in out) {
        out["#step"] = out.step - 1
        delete out.step
    }
    return out
}

export function reachPoint(cond) {
    const out = {}
    for (const name in cond)
        out[name] = Array.isArray(cond[name]) ? (cond[name][0] + cond[name][1]) / 2 : cond[name]
    return out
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
    case "place":
        return ex.pins.map(() => null)
    case "moves":
        return ex.steps.map(() => [])
    case "worked":
        return isExample(ex) ? workedStep(ex, ex.steps.map(() => [])) : showGiven(ex, ex.steps.map(() => []))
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
        return tableBlanks(ex).map(blank => String(blankAnswer(blank)))
    case "hotspot":
        return ex.path ? ex.path.map(targetCentre) : targetCentre(ex.target)
    case "place":
        return ex.pins.map(pin => pin.text)
    case "moves":
        return ex.steps.map(step => [step.correct])
    case "worked":
        return ex.steps.map(step => [step.correct ?? 0])
    case "mark":
        return [...ex.right]
    case "reach":
        return reachPoint(ex.goal)
    }
    return []
}

export const blankHit = (ex, typed, target) => (typeof target === "string" ? typed === target : Math.abs(parseNumber(typed) - target) <= ex.tolerance)

export function placementDone(ex, v) {
    switch (ex.kind) {
    case "order":
        return v.length === ex.items.length
    case "table":
        return tableBlanks(ex).every((blank, i) => (isWordBlank(blank) ? v[i] !== "" : !Number.isNaN(parseNumber(v[i]))))
    case "hotspot":
        return ex.path ? tracePath(ex.path, v).done : v.length === 2
    case "moves":
        return movesAt(ex, v) === ex.steps.length
    case "worked":
        return workedAt(ex, v) === ex.steps.length
    case "mark":
        return v.length > 0
    case "reach":
        return true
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
        return tableBlanks(ex).map((blank, i) => !blankHit(ex, v[i], blankAnswer(blank)))
    case "hotspot":
        return ex.path ? [] : [v.length === 2 && !inTarget(ex.target, v)]
    case "place":
        return ex.pins.map((pin, i) => v[i] !== null && v[i] !== pin.text)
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
    if (ex.steps || ex.path)
        return wrongPicks(ex, v) === 0
    if (ex.kind === "reach")
        return holds(ex.goal, v)
    return !misplaced(ex, v).some(Boolean)
}

export function placedWhys(ex, v) {
    switch (ex.kind) {
    case "match":
        return (ex.misses ?? []).filter(miss => ex.pairs.some((pair, i) => pair.left === miss.left && same(matchRights(ex)[v[i]], miss.right))).map(miss => miss.why)
    case "build":
        return (ex.misses ?? []).filter(miss => v.includes(miss.token)).map(miss => miss.why)
    case "table": {
        const wrongs = flatten(tableBlanks(ex).map((blank, i) => (blank.wrong ?? []).find(line => line.why && blankHit(ex, v[i], line.text ?? line.value))?.why ?? []))
        const misses = (ex.misses ?? []).filter(miss => tableBlanks(ex).some((blank, i) => isWordBlank(blank) && v[i] === miss.text && blank.answerText !== miss.text)).map(miss => miss.why)
        return wrongs.concat(misses.filter(why => !wrongs.includes(why)))
    }
    case "place":
        return (ex.misses ?? []).filter(miss => v[miss.pin] === miss.chip).map(miss => miss.why)
    case "hotspot":
        return ex.miss && misplaced(ex, v)[0] ? [ex.miss] : []
    case "mark":
        return (ex.misses ?? []).filter(miss => miss.units.some(unit => v.includes(unit))).map(miss => miss.why)
    case "reach":
        return (ex.misses ?? []).filter(miss => holds(miss.when, v)).map(miss => miss.why)
    }
    return []
}

const marked = (text, off) => (off ? `${text} ✗` : text)
const round = n => Math.round(n * 100) / 100

function boxName(scene, point) {
    const ticks = scene?.space?.xTicks
    if (ticks?.length) {
        const nearest = ticks.reduce((best, tick) => (Math.abs(tick.x - point[0]) < Math.abs(best.x - point[0]) ? tick : best))
        if (Math.abs(nearest.x - point[0]) <= 0.5)
            return nearest.label
    }
    const objects = scene?.objects ?? []
    const boxes = objects.filter(o => o.type === "rect" && o.w > 0 && o.h > 0 && !/_hit$/.test(o.id ?? "") && inTarget(o, point))
    const box = boxes.reduce((best, o) => (!best || o.w * o.h < best.w * best.h ? o : best), null)
    if (!box)
        return `(${point.map(round).join(", ")})`
    const group = box.group?.[0]
    const words = group ? objects.filter(o => o.type === "label" && o.group?.[0] === group && o.text).map(o => o.text) : []
    return words.length ? words.join(" ") : box.id ?? `(${point.map(round).join(", ")})`
}

function movesLine(ex, picks, i) {
    const step = ex.steps[i]
    return `${i + 1}. ${picks.map(pick => marked(step.options[pick].text, pick !== step.correct)).join(" → ")}`
}

function workedLine(step, picks, i) {
    return `line ${i + 1}: ${picks.map(pick => marked(`$${step.options[pick].tex}$`, pick !== step.correct)).join(" → ")}`
}

function pathLine(ex, v, scene) {
    let reached = 0
    return `tapped: ${v.map(tap => {
        const hit = reached < ex.path.length && inTarget(ex.path[reached], tap)
        if (hit)
            reached++
        return marked(boxName(scene, tap), !hit)
    }).join(", ")}`
}

function cellName(ex, row, column) {
    if (ex.vector)
        return ex.vector === "ijk" ? "ijk"[column] : `component ${column + 1}`
    const rowName = ex.rowLabels?.[row] ?? `row ${row + 1}`
    const columnName = ex.header?.[column] ?? `column ${column + 1}`
    return `${rowName}, ${columnName}`
}

export function describePlacement(ex, v, scene) {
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
        if (ex.path)
            return pathLine(ex, v, scene)
        return marked(`tapped ${boxName(scene, v)}`, off[0])
    case "place":
        return ex.pins.map((pin, i) => marked(`${pin.text} ← ${v[i] ?? "nothing"}`, off[i])).join("; ")
    case "moves":
        return v.map((picks, i) => movesLine(ex, picks, i)).filter((line, i) => v[i].length).join("; ")
    case "worked":
        return ex.steps.map((step, i) => (step.options && v[i].length ? workedLine(step, v[i], i) : "")).filter(Boolean).join("; ")
    case "mark": {
        const text = unit => markUnits(ex)[unit].text
        if (ex.by === "line")
            return v.map(unit => marked(`line ${unit + 1}: ${text(unit)}`, off[unit])).join("; ")
        const missed = ex.right.filter(unit => !v.includes(unit)).map(text)
        return [`tapped: ${v.map(unit => marked(text(unit), off[unit])).join(", ")}`, ...(missed.length ? [`not found: ${missed.join(", ")}`] : [])].join("; ")
    }
    case "reach":
        return marked(Object.keys(v).map(name => `${name} = ${typeof v[name] === "number" ? round(v[name]) : v[name]}`).join(", "), !holds(ex.goal, v))
    }
    return ""
}

const LABEL_MARGIN = 6
const LABEL_GAP = 4
const LABEL_LIFT = 10
const LABEL_INSET = 10
const MIN_BOX_H = 18
const MIN_SCALE = 0.6

function spread(wanted, sizes, lo, hi) {
    const order = wanted.map((_, i) => i).sort((a, b) => wanted[a] - wanted[b])
    const at = [...wanted]
    let floor = lo
    for (const i of order) {
        at[i] = Math.max(at[i], floor)
        floor = at[i] + sizes[i] + LABEL_GAP
    }
    let ceiling = hi
    for (const i of [...order].reverse()) {
        at[i] = Math.max(lo, Math.min(at[i], ceiling - sizes[i]))
        ceiling = at[i] - LABEL_GAP
    }
    return at
}

function labelInside(r, size) {
    const scale = Math.min(1, (r.w - 2 * LABEL_GAP) / size.w)
    const boxy = r.h >= MIN_BOX_H && scale >= MIN_SCALE
    if (!boxy && !(scale === 1 && size.h <= r.h + LABEL_GAP))
        return null
    const w = size.w * scale
    const h = size.h * scale
    return { box: { x: r.x + r.w / 2 - w / 2, y: r.y + r.h / 2 - h / 2, w, h }, anchor: "center", scale }
}

function labelRows(ids, spots, sizes, frame) {
    const room = frame.w - 2 * LABEL_MARGIN
    const rows = []
    for (const i of [...ids].sort((a, b) => spots[a].x - spots[b].x)) {
        const row = rows.find(r => r.reduce((n, j) => n + sizes[j].w + LABEL_GAP, sizes[i].w) <= room)
        if (row)
            row.push(i)
        else
            rows.push([i])
    }
    const out = {}
    let above = Math.min(...ids.map(i => spots[i].region.y)) - LABEL_LIFT
    let below = Math.max(...ids.map(i => spots[i].region.y + spots[i].region.h)) + LABEL_LIFT
    for (const row of rows) {
        const h = Math.max(...row.map(i => sizes[i].h))
        const up = above - h >= LABEL_MARGIN || below + h > frame.h - LABEL_MARGIN
        const y = up ? above - h : below
        if (up)
            above -= h + LABEL_GAP
        else
            below += h + LABEL_GAP
        const xs = spread(row.map(i => spots[i].x - sizes[i].w / 2), row.map(i => sizes[i].w), LABEL_MARGIN, frame.w - LABEL_MARGIN)
        row.forEach((i, k) => {
            const r = spots[i].region
            const { w, h: ih } = sizes[i]
            const top = y + (h - ih) / 2
            out[i] = { box: { x: xs[k], y: top, w, h: ih }, anchor: "center", scale: 1, leader: [spots[i].x, up ? r.y : r.y + r.h, xs[k] + w / 2, top + ih / 2] }
        })
    }
    return out
}

export function layoutPlaced(spots, sizes, frame) {
    const out = spots.map(() => null)
    const outside = []
    spots.forEach((spot, i) => {
        if (!sizes[i] || !spot.region)
            return
        out[i] = labelInside(spot.region, sizes[i])
        if (!out[i])
            outside.push(i)
    })
    if (outside.length)
        Object.assign(out, labelRows(outside, spots, sizes, frame))
    const points = spots.map((_, i) => i).filter(i => sizes[i] && !spots[i].region)
    for (const left of [true, false]) {
        const ids = points.filter(i => spots[i].x < frame.w / 2 === left)
        const covers = i => (left ? LABEL_MARGIN + sizes[i].w + LABEL_GAP > spots[i].x : frame.w - LABEL_MARGIN - sizes[i].w - LABEL_GAP < spots[i].x)
        const wanted = ids.map(i => {
            const { h } = sizes[i]
            const { y } = spots[i]
            if (!covers(i))
                return y - h / 2
            return y - LABEL_LIFT - h >= LABEL_MARGIN ? y - LABEL_LIFT - h : y + LABEL_LIFT
        })
        const tops = spread(wanted, ids.map(i => sizes[i].h), LABEL_MARGIN, frame.h - LABEL_MARGIN)
        ids.forEach((i, k) => {
            const { w, h } = sizes[i]
            const x = left ? LABEL_MARGIN : frame.w - LABEL_MARGIN - w
            const reach = left ? LABEL_MARGIN + LABEL_INSET : frame.w - LABEL_MARGIN - LABEL_INSET
            out[i] = { box: { x, y: tops[k], w, h }, anchor: left ? "start" : "end", scale: 1, leader: [spots[i].x, spots[i].y, reach, tops[k] + h / 2] }
        })
    }
    return out
}
