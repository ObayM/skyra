import { beforeAll, expect, test } from "bun:test"
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { builtCards, cardsProblem } from "../src/cards.ts"
import { figuresDir } from "../src/providers/figure.ts"

const card = { concept: "Slope", front: "What is the slope of $y = 2x$?", back: "$2$" }
const line = "scene plane {\n  x: [-4, 4]\n  y: [-4, 4]\n  curve f = 2*x\n}"

beforeAll(() => {
  process.env.SKYRA_DATA = mkdtempSync(join(tmpdir(), "skyra-cards-"))
  mkdirSync(figuresDir(), { recursive: true })
  writeFileSync(join(figuresDir(), "ab12.png"), "png")
})

test("a card can carry a scene on one side and a figure on the other", async () => {
  const built = await builtCards([{ ...card, front_scene: line, back_picture: "/figures/ab12.png" }])
  if ("error" in built) throw new Error(built.error)
  const [made] = built.cards as any[]
  expect(made).toMatchObject({ ...card, backPicture: "ab12.png" })
  expect(made.frontScene.space.type).toBe("plane")
  expect(made.front_scene).toBeUndefined()
})

test("a broken scene or an unknown picture names the card", async () => {
  expect((await builtCards([card, { ...card, back_scene: "scene plane {" }]) as any).error).toStartWith("Card 2, answer: ")
  expect((await builtCards([{ ...card, front_picture: "/figures/none.png" }]) as any).error).toBe('Card 1, question: There is no picture "/figures/none.png". Give the src from crop_figure.')
})

test("a set of cards is checked before it is shown", () => {
  expect(cardsProblem([card], 1)).toBeNull()
  expect(cardsProblem([card, card], 1)).toBe("Offer 1 to 1 cards at a time. You gave 2.")
  expect(cardsProblem([{ ...card, back: " " }], 3)).toBe("Card 1 needs a concept, a question and an answer.")
  expect(cardsProblem([{ ...card, front_scene: line, front_picture: "/figures/ab12.png" }], 3)).toBe("Card 1 can show a scene or a picture on a side, not both.")
})
