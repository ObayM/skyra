import { expect, test } from "bun:test"
import { clean, wordLead } from "../src/clean"
import { parse } from "../src/markdown"

const read = (markdown: string) => parse(clean(markdown).text, false)
const kinds = (markdown: string) => read(markdown).map(block => block.kind)

test("lists hold nested lists and stop at the next paragraph", () => {
  const [list, after] = read("- one\n   - deep\n   - deeper\n- two\n\nafter") as any[]
  expect(list.items).toHaveLength(2)
  expect(list.items[0].map((block: any) => block.kind)).toEqual(["text", "list"])
  expect(list.items[0][1].items).toHaveLength(2)
  expect(after.text).toBe("after")
})

test("items apart by blank lines are one list", () => {
  const [list, ...rest] = read("3. one\n\n4. two\n\n5. three") as any[]
  expect(list).toMatchObject({ kind: "list", ordered: true, start: 3 })
  expect(list.items).toHaveLength(3)
  expect(rest).toEqual([])
})

test("a table keeps a bar that belongs to a formula", () => {
  const [table] = read("| a | b |\n|:-:|--:|\n| $|x|$ | 2 |") as any[]
  expect(table.rows[0]).toHaveLength(2)
  expect(table.align).toEqual(["center", "end"])
})

test("headings, rules, quotes and code are blocks", () => {
  expect(kinds("# Title\ntext\n---\n> said\n\n```\n# not $a$ title\n```")).toEqual(["heading", "text", "rule", "quote", "code"])
  expect(read("```\nx = $a$\n```")).toEqual([{ kind: "code", text: "x = $a$" }])
})

test("each paragraph takes its own direction and a formula follows its neighbour", () => {
  expect(read("الضوء ينكسر.\n\n$x = 1$\n\nLight bends.").map((block: any) => block.rtl)).toEqual([true, true, false])
})

test("a bold English term does not turn an Arabic sentence around", () => {
  expect((read("قانون **Snell law of refraction** مهم") as any[])[0].rtl).toBe(true)
})

test("bold left open is closed", () => {
  expect(clean("a **b").text).toBe("a **b**")
  expect(clean("a **b** **").text).toBe("a **b** ")
})

test("an arrow that leads on to Arabic words points left", () => {
  const { math } = clean("- الصوديوم $\\mathrm{Na} \\to$ أيون موجب")
  expect(math.map(({ tex }) => tex)).toEqual(["\\mathrm{Na}", "\\leftarrow"])
  expect(clean("Sodium $\\mathrm{Na} \\to$ an ion").math[0].tex).toBe("\\mathrm{Na} \\to")
})

test("a number and its unit stay together inside Arabic", () => {
  expect(clean("الطول 5 cm تقريبًا").text).toBe("الطول \u20665 cm\u2069 تقريبًا")
  expect(wordLead("الطول \u20665 cm\u2069")).toBe(1)
})
