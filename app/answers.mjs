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
