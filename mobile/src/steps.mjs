const HIDDEN = new Set(["result", "plan", "check", "next", "error"])
const TURNS = new Set(["learner", "result", "check"])
const PAGE = 500
const HEADING = /^#{1,6}\s/
const FENCE = /^\s*(```|~~~)/
const BLOCK = /^\s*([-*+>|#]|\d+[.)]\s|\$\$|```|~~~)/

export const stepsOf = (messages, after) => layOut(messages, after).steps

export function layOut(messages, after = {}) {
    const steps = []
    let live = -1
    for (const turn of turnsOf(messages.filter(message => !hidden(message)))) {
        const asked = steps.findIndex(step => has(step, after[turn[0].id]))
        if (asked >= 0)
            live = asked
        const open = turn[0].role === "result" && !steps.slice(live + 1).some(asks)
        for (const next of gather(turn.filter(message => !HIDDEN.has(message.role))).flatMap(split)) {
            const kept = answering(steps[live], next)
            if (!kept)
                continue
            if (open)
                live = steps.length - 1
            steps.splice(++live, 0, kept)
        }
    }
    return { steps, live }
}

const has = (step, id) => !!id && (step.id === id || step.messages.some(message => message.id === id))
const asks = step => step.messages.at(-1).role === "exercise"
const hidden = message => message.role === "cards" && message.progress?.replaced

function turnsOf(messages) {
    const turns = []
    for (const message of messages) {
        if (!turns.length || (TURNS.has(message.role) && turns.at(-1).at(-1).role !== "learner"))
            turns.push([])
        turns.at(-1).push(message)
    }
    return turns
}

function answering(before, next) {
    const said = next.messages.findIndex(message => message.role !== "switch")
    const [reply, rest] = before?.messages.at(-1).role === "exercise" && !before.reply && said >= 0 ? replyIn(next.messages[said]) : []
    if (!reply)
        return next
    before.reply = reply
    const messages = [...next.messages.slice(0, said), ...(rest ? [rest] : []), ...next.messages.slice(said + 1)]
    return messages.length ? { ...next, messages } : null
}

function replyIn(message) {
    if (message.role !== "agent")
        return []
    const blocks = textOf(message).trim().split(/\n\s*\n/)
    if (!blocks[0] || BLOCK.test(blocks[0]))
        return []
    const end = blocks.findIndex(block => !/[:：]$/.test(block.trim())) + 1 || blocks.length
    const rest = blocks.slice(end).join("\n\n")
    return [{ ...message, id: `${message.id}:reply`, text: blocks.slice(0, end).join("\n\n") }, rest ? { ...message, text: rest } : null]
}

function gather(messages) {
    const groups = []
    for (const message of messages) {
        const open = groups.at(-1)
        if (open && joins(open, message))
            open.push(message)
        else
            groups.push([message])
    }
    return groups
}

function joins(group, message) {
    const has = role => group.some(earlier => earlier.role === role)
    switch (message.role) {
    case "learner":
        return group.every(earlier => earlier.role === "learner")
    case "exercise":
        return !has("exercise")
    default:
        return !has("exercise") && !has("scene")
    }
}

function split(messages) {
    const pages = [[]]
    let length = 0
    for (const message of messages) {
        for (const section of message.role === "agent" ? sections(message) : [message]) {
            if (length >= PAGE && opensWithHeading(section)) {
                pages.push([])
                length = 0
            }
            const open = pages.at(-1).at(-1)
            if (open?.of === section.of && section.of)
                pages.at(-1).splice(-1, 1, { ...open, text: `${open.text}\n\n${section.text}` })
            else
                pages.at(-1).push(section)
            length += message.role === "agent" ? section.text.length : 0
        }
    }
    return pages.map(step)
}

const textOf = message => message.text ?? ""
const opensWithHeading = message => message.role === "agent" && HEADING.test(textOf(message))

function sections(message) {
    const parts = [[]]
    let fenced = false
    for (const line of textOf(message).split("\n")) {
        if (FENCE.test(line))
            fenced = !fenced
        if (!fenced && HEADING.test(line) && parts.at(-1).some(earlier => earlier.trim()))
            parts.push([])
        parts.at(-1).push(line)
    }
    return parts.map((lines, at) => ({ ...message, id: at ? `${message.id}:${at}` : message.id, of: message.id, text: lines.join("\n").trim() }))
}

const step = messages => ({ id: messages[0].id, messages })
