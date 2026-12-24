import { expect, test } from "bun:test"
import { stepsOf } from "../src/steps.mjs"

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

test("bookkeeping messages are left out and do not cut a step", () => {
    const messages = ["result", "plan", "agent", "check", "switch", "result", "exercise", "result", "cards", "next"].map(role => say(role))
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

test("a long text without headings, or with a scene, stays whole", () => {
    expect(stepsOf([say("agent", long("One").repeat(3))])).toHaveLength(1)
    expect(stepsOf([say("agent", [long("## One"), long("## Two")].join("\n\n")), say("scene")])).toHaveLength(1)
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

test("a text that leads into something else is not cut", () => {
    for (const text of ["Remember this:\n\n$$x$$", "- one\n- two\n\nmore", "## Next\n\nmore", "Long. ".repeat(100)])
        expect(stepsOf([say("exercise"), say("agent", text)]).map(step => step.reply)).toEqual([undefined, undefined])
})
