import { describePlacement, isExample, solution } from "./answers.mjs"

const CAP = 40000

export function sessionsOf(data) {
    return Object.assign({}, data.sessions, data.session ? { [data.provider ?? "claude"]: data.session } : {})
}

export function seenOf(data) {
    return data.seen ?? { [data.provider ?? "claude"]: (data.messages ?? []).length }
}

export function behindOf(messages, known, seen, behind) {
    const ids = new Set(known)
    const first = ids.size ? messages.findIndex(message => !ids.has(message.id)) : -1
    if (first < 0)
        return behind
    return Object.assign({}, ...Object.entries(seen).map(([provider, count]) => ({ [provider]: Math.min(first, count, behind[provider] ?? count) })))
}

export function caughtUp(behind, provider) {
    return Object.assign({}, ...Object.entries(behind).filter(([name]) => name !== provider).map(([name, at]) => ({ [name]: at })))
}

export function movedOn(messages, at) {
    return at === undefined ? messages : [...messages.slice(0, at), { role: "switch", text: "another device" }, ...messages.slice(at)]
}

function exerciseLine(pose, progress) {
    const { exercise, guess, probe } = JSON.parse(pose)
    const { outcome } = JSON.parse(progress || "{}")
    if (isExample(exercise))
        return `[Worked example to read: ${exercise.prompt} Lines: ${exercise.steps.map(step => `$${step.tex}$`).join("; ")}.${outcome ? "" : " Not read to the end yet."}]`
    const choices = exercise.options ? ` Choices: ${exercise.options.map(option => option.text).join(" | ")}.` : ""
    const key = guess ? "" : exercise.kind === "quiz" ? exercise.options[exercise.correct].text
              : exercise.kind === "numeric" ? `${exercise.answers[0]}${exercise.unit ? ` ${exercise.unit}` : ""}`
              : describePlacement(exercise, solution(exercise))
    const open = outcome ? "" : " Not answered yet."
    const name = guess ? "Guess" : probe ? "Quick check" : exercise.kind === "worked" ? "Worked solution with blanks" : "Exercise"
    return `[${name}: ${exercise.prompt}${choices}${key ? ` Answer: ${key}.` : ""}${open}]`
}

function appNote(text) {
    const [, tag, body] = /^<(\w+)>([\s\S]*)<\/\1>$/.exec(text.trim()) ?? [null, "from_the_app", text]
    return `[${tag}: ${body}]`
}

function checkLine(message) {
    const pad = message.typed ? `[Check my work, typed on the pad:\n${message.typed}]` : `[Check my work, ${message.lines} handwritten lines on the pad]`
    return message.text ? `Learner: ${message.text}\n${pad}` : pad
}

function lineOf(message) {
    switch (message.role) {
    case "learner":
        return `Learner: ${message.text}${message.photo ? " [sent with a photo]" : ""}`
    case "agent":
        return `Skyra: ${message.text}`
    case "check":
        return checkLine(message)
    case "pad":
        return `[Pad: the first wrong step is line ${message.wrong}]`
    case "scene":
        return `[Scene: ${message.title}]`
    case "exercise":
        return exerciseLine(message.pose, message.progress)
    case "result":
        return appNote(message.text)
    case "next":
        return `[Skyra suggested the next lesson: ${message.title}]`
    case "cards":
        return `[Skyra offered ${message.cards.length} review cards: ${message.cards.map(card => card.front).join(" / ")}]`
    case "added":
        return `[The learner added files: ${message.text.split("\n").join(", ")}]`
    case "switch":
        return `[Switched to ${message.text}]`
    case "mark":
        return `[Exam question ${message.number} of ${message.total} marked ${message.result}: ${message.concept}]`
    case "exam_done":
        return `[Exam finished: ${message.right} right, ${message.partly} partly right, of ${message.total}. Weak: ${message.weak.join(", ") || "none"}]`
    default:
        return ""
    }
}

function planLine(plan) {
    const kept = plan.concepts.filter(concept => !concept.dropped)
    const names = earned => kept.filter(concept => !!concept.earned === earned).map(concept => concept.name).join(", ") || "none"
    return `Lesson plan "${plan.title}". Earned: ${names(true)}. Still to learn: ${names(false)}.`
}

function newestFrom(lines, cap) {
    let from = lines.length
    let used = 0
    while (from > 0 && (from === lines.length || used + lines[from - 1].length <= cap)) {
        used += lines[from - 1].length
        from--
    }
    return from
}

export function handoff(messages, seen, plan, cap = CAP) {
    const since = messages.slice(seen ?? 0)
    if (seen === undefined ? !messages.length : !since.some(message => message.role === "switch"))
        return ""
    const lines = since.map(lineOf).filter(Boolean)
    const from = newestFrom(lines, cap)
    const intro = seen === undefined
        ? "The learner switched this chat to you from another agent. This is the chat so far, as the app recorded it. Skyra's earlier lines were written by that agent. Carry on from where it stopped."
        : "The learner switched this chat back to you. This is what happened since you last saw it."
    const parts = [intro]
    if (from)
        parts.push(`(${from} earlier ${from === 1 ? "message" : "messages"} left out)`)
    parts.push(...lines.slice(from))
    if (plan)
        parts.push(planLine(plan))
    return `<handoff>\n${parts.join("\n\n")}\n</handoff>`
}
