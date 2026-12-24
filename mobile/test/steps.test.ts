import { expect, test } from "bun:test"
import { layOut, stepsOf } from "../src/steps.mjs"

type Said = { role: string; text: string }

let count = 0
const say = (role: string, text = "") => ({ id: `m${++count}`, pos: count, role, text })
const shape = (messages: object[]) => stepsOf(messages).map(step => step.messages.map((message: Said) => message.role).join(" "))
const long = (heading: string) => `${heading}\n\n${"Light bends when it slows down. ".repeat(25)}`

test("text and the scene or exercise it leads to are one step", () => {
    expect(shape([say("agent"), say("scene"), say("agent"), say("exercise")])).toEqual(["agent scene", "agent exercise"])
})

test("an exercise right after a scene stays with it", () => {
    expect(shape([say("agent"), say("scene"), say("exercise"), say("exercise")])).toEqual(["agent scene exercise", "exercise"])
})

test("two scenes in a row are two steps", () => {
    expect(shape([say("scene"), say("scene")])).toEqual(["scene", "scene"])
})

test("a learner message opens the step it belongs to", () => {
    expect(shape([say("agent"), say("learner"), say("agent"), say("exercise"), say("learner"), say("learner"), say("agent")]))
        .toEqual(["agent", "learner agent exercise", "learner learner agent"])
})

test("a switched agent shows as a line, and the answer to an exercise still sits under it", () => {
    const messages = ["learner", "switch", "agent", "exercise", "result", "switch", "agent"].map(role => say(role, role === "agent" ? "Right." : ""))
    const steps = stepsOf(messages)
    expect(steps.map(step => step.messages.map((message: Said) => message.role).join(" "))).toEqual(["learner switch agent exercise", "switch"])
    expect(steps[0].reply.role).toBe("agent")
})

test("bookkeeping messages are left out and do not cut a step", () => {
    const messages = ["result", "plan", "agent", "exercise", "result", "next", "error"].map(role => say(role))
    expect(shape(messages)).toEqual(["agent exercise"])
})

test("roles from a newer app stay visible", () => {
    expect(shape([say("agent"), say("hologram"), say("exercise")])).toEqual(["agent hologram exercise"])
})

test("a long text splits at its headings", () => {
    const text = [long("## One"), long("## Two"), long("## Three")].join("\n\n")
    const found = stepsOf([say("learner", "why?"), say("agent", text), say("exercise")])
    expect(found.map(step => step.messages.map((message: Said) => message.role).join(" "))).toEqual(["learner agent", "agent", "agent exercise"])
    expect(found.map(step => step.messages.find((message: Said) => message.role === "agent").text.split("\n")[0])).toEqual(["## One", "## Two", "## Three"])
    expect(new Set(found.map(step => step.id)).size).toBe(3)
})

test("a long text without headings stays whole, a scene joins its last part", () => {
    expect(stepsOf([say("agent", long("One").repeat(3))])).toHaveLength(1)
    expect(shape([say("agent", [long("## One"), long("## Two")].join("\n\n")), say("scene")])).toEqual(["agent", "agent scene"])
})

test("a reply that is still being written never moves what is already shown", () => {
    const text = [long("## One"), long("## Two"), "Now this:", "$$x$$", "## Three", "- a\n- b"].join("\n\n")
    const before = [say("agent", "Look."), say("exercise"), say("result")]
    const reply = say("agent", `Right, that holds:\n\n$$2x$$\n\n${text}`)
    let ids: string[] = []
    for (let end = 1; end <= reply.text.length; end += 7) {
        const next = stepsOf([...before, { ...reply, text: reply.text.slice(0, end) }]).map(step => step.id)
        expect(next.slice(0, ids.length)).toEqual(ids)
        ids = next
    }
    expect(ids).toHaveLength(4)
})

test("a short text keeps its headings together", () => {
    expect(stepsOf([say("agent", "# One\nshort\n# Two\nshort")])).toHaveLength(1)
})

test("a hash inside a code block is not a heading", () => {
    expect(stepsOf([say("agent", `${long("Look at this.")}\n\n\`\`\`\n# a comment\n\`\`\`\n${long("Done.")}`)])).toHaveLength(1)
})

test("step ids do not change when the lesson grows", () => {
    const messages = [say("agent"), say("scene"), say("agent")]
    const before = stepsOf(messages).map(step => step.id)
    expect(stepsOf([...messages, say("exercise"), say("agent")]).map(step => step.id).slice(0, 2)).toEqual(before)
})

test("nothing to show is no steps", () => {
    expect(stepsOf([])).toEqual([])
    expect(stepsOf([say("result"), say("plan")])).toEqual([])
})

test("the teacher's reply stays under the exercise it answers", () => {
    const found = stepsOf([say("agent", "Look."), say("exercise"), say("agent", "Right, it doubles.\n\nNow the next idea.\n\n- one"), say("exercise")])
    expect(found.map(step => [step.messages.map((message: Said) => message.text), step.reply?.text])).toEqual([
        [["Look.", ""], "Right, it doubles."],
        [["Now the next idea.\n\n- one", ""], undefined],
    ])
})

test("a message that only replies does not leave an empty step", () => {
    const found = stepsOf([say("exercise"), say("agent", "Right."), say("exercise")])
    expect(found.map(step => [step.messages.map((message: Said) => message.role).join(" "), step.reply?.text])).toEqual([["exercise", "Right."], ["exercise", undefined]])
    expect(stepsOf([say("exercise"), say("agent", "Right.")])).toHaveLength(1)
})

test("a reply keeps what it leads into, a list or heading is no reply", () => {
    const replies = (text: string) => stepsOf([say("exercise"), say("agent", text)]).map(step => step.reply?.text)
    expect(replies("Remember this:\n\n$$x$$\n\nNext.")).toEqual(["Remember this:\n\n$$x$$", undefined])
    for (const text of ["- one\n- two\n\nmore", "## Next\n\nmore"]) expect(replies(text)).toEqual([undefined, undefined])
})

test("a question asked in the middle is answered right there", () => {
    const [first, second, exercise, question, answer, result, reply] = [say("agent", "One"), say("scene"), say("exercise"), say("learner", "Why?"), say("agent", "Because."), say("result"), say("agent", "Right.")]
    const other = say("agent", "Two")
    const messages = [first, second, other, exercise, question, answer, result, reply]
    const { steps, live } = layOut(messages, { [question.id]: first.id, [result.id]: other.id })
    expect(steps.map(step => step.messages.map((message: Said) => message.text || message.role).join(" "))).toEqual(["One scene", "Why? Because.", "Two exercise"])
    expect(steps[2].reply.text).toBe("Right.")
    expect(live).toBe(2)
    expect(layOut(messages.slice(0, 5), { [question.id]: first.id }).live).toBe(1)
    expect(layOut(messages, {}).steps.map(step => step.id)).toEqual([first.id, other.id, question.id, reply.id])
})

test("after a question on an open exercise, its answer replies there and the lesson goes on at the end", () => {
    const [exercise, question, answer, result, reply, next] = [say("exercise"), say("learner", "Why?"), say("agent", "Because."), say("result"), say("agent", "Right.\n\nNow this."), say("exercise")]
    const messages = [exercise, question, answer, result, reply, next]
    const { steps, live } = layOut(messages, { [result.id]: exercise.id })
    expect(steps.map(step => step.id)).toEqual([exercise.id, question.id, reply.id])
    expect([steps[0].reply.text, live]).toEqual(["Right.", 2])
    expect(layOut(messages.slice(0, 4), { [result.id]: exercise.id }).live).toBe(0)
})
