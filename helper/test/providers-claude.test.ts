import { expect, test } from "bun:test"
import { newerThan } from "../src/providers/claude.ts"

test("an older Claude Code gets the models it can't list yet", () => {
  expect(newerThan("2.1.353", "opus")).toEqual({ model: "claude-opus-5-6", name: "Opus 5.6" })
  expect(newerThan("2.1.99", "sonnet")?.model).toBe("claude-sonnet-5-6")
  expect(newerThan("2.1.353", "haiku")).toBeNull()
})

test("a Claude Code that lists them is left alone", () => {
  expect(newerThan("2.1.354", "opus")).toBeNull()
  expect(newerThan("2.2.0", "opus")).toBeNull()
  expect(newerThan(null, "opus")).toBeNull()
})
