const HIDDEN = new Set(["result", "plan", "check", "switch", "next", "cards"])
const LONG = 1200
const HEADING = /^#{1,6}\s/
const FENCE = /^\s*(```|~~~)/
const BLOCK = /^\s*([-*+>|#]|\d+[.)]\s|\$\$|```|~~~)/
const REPLY = 400

export function stepsOf(messages) {
    return answered(gather(messages.filter(message => !HIDDEN.has(message.role))).flatMap(split))
}

function answered(steps) {
    const kept = []
    for (const next of steps) {
        const before = kept.at(-1)
        const [reply, rest] = before?.messages.at(-1).role === "exercise" ? replyIn(next.messages[0]) : []
        if (reply)
            before.reply = reply
        const messages = reply ? [...(rest ? [rest] : []), ...next.messages.slice(1)] : next.messages
        if (messages.length)
            kept.push({ ...next, messages })
    }
    return kept
}

function replyIn(message) {
    if (message.role !== "agent")
        return []
    const [first, ...rest] = textOf(message).trim().split(/\n\s*\n/)
    if (first.length > REPLY || BLOCK.test(first) || /[:：]$/.test(first.trim()))
        return []
    return [{ ...message, id: `${message.id}:reply`, text: first }, rest.length ? { ...message, text: rest.join("\n\n") } : null]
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
    const length = messages.reduce((total, message) => total + (message.role === "agent" ? textOf(message).length : 0), 0)
    if (length <= LONG || messages.some(message => message.role === "scene"))
        return [step(messages)]
    const pages = [[]]
    for (const message of messages) {
        const [first, ...rest] = message.role === "agent" ? sections(message) : [message]
        if (opensWithHeading(first) && pages.at(-1).some(earlier => earlier.role === "agent"))
            pages.push([])
        pages.at(-1).push(first)
        pages.push(...rest.map(section => [section]))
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
    return parts.map((lines, at) => (at ? { ...message, id: `${message.id}:${at}`, text: lines.join("\n").trim() } : { ...message, text: lines.join("\n").trim() }))
}

const step = messages => ({ id: messages[0].id, messages })
