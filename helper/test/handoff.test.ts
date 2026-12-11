import { expect, test } from "bun:test"
import { sessionsOf } from "../../app/handoff.mjs"

test("each provider resumes its own session, old chat files included", () => {
  expect(sessionsOf({ provider: "claude", session: "c-1" })).toEqual({ claude: "c-1" })
  expect(sessionsOf({ session: "c-1" })).toEqual({ claude: "c-1" })
  expect(sessionsOf({ provider: "agy", session: "", sessions: { claude: "c-1" } })).toEqual({ claude: "c-1" })
  expect(sessionsOf({ provider: "agy", session: "s-2", sessions: { claude: "c-1", agy: "s-1" } })).toEqual({ claude: "c-1", agy: "s-2" })
  expect(sessionsOf({ provider: "codex", sessions: { claude: "c-1", agy: "s-1" } }).codex).toBeUndefined()
})
