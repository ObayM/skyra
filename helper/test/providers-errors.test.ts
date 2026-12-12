import { expect, test } from "bun:test"
import { agyKind, agyResetsAt, codexKind, codexResetsAt } from "../src/providers/errors.ts"

test("codex kinds", () => {
  expect(codexKind("unauthorized")).toBe("signed_out")
  expect(codexKind({ httpConnectionFailed: { httpStatusCode: 401 } })).toBe("signed_out")
  for (const code of ["usageLimitExceeded", "rateLimitExceeded", "apiKeySpendLimitExceeded", "projectSpendLimitExceeded", "organizationSpendLimitExceeded"]) expect(codexKind(code)).toBe("limit")
  expect(codexKind({ responseTooManyFailedAttempts: { httpStatusCode: 429 } })).toBe("limit")
  for (const code of ["httpConnectionFailed", "responseStreamConnectionFailed", "responseStreamDisconnected"]) expect(codexKind({ [code]: { httpStatusCode: null } })).toBe("offline")
  expect(codexKind({ httpConnectionFailed: { httpStatusCode: 503 } })).toBe("unknown")
  for (const code of ["serverOverloaded", "contextWindowExceeded", "modelNotFound", "cyberPolicy", "other"]) expect(codexKind(code)).toBe("unknown")
  expect(codexKind(null, "error sending request for url (https://chatgpt.com/backend-api/codex/responses)")).toBe("offline")
  expect(codexKind(null, "Not logged in. Run codex login")).toBe("signed_out")
  expect(codexKind(null, "something else")).toBe("unknown")
})

test("codex reset time comes from the full window", () => {
  expect(codexResetsAt({ primary: { usedPercent: 40, resetsAt: 100 }, secondary: { usedPercent: 100, resetsAt: 50 } })).toBe(new Date(50_000).toISOString())
  expect(codexResetsAt({ primary: { usedPercent: 10, resetsAt: 100 } })).toBe(new Date(100_000).toISOString())
  expect(codexResetsAt({})).toBeNull()
})

test("agy kinds", () => {
  expect(agyKind("Authentication required", -32000)).toBe("signed_out")
  expect(agyKind("No browser is available here to sign in", -32603)).toBe("signed_out")
  expect(agyKind("error getting token source: You are not logged into Antigravity.")).toBe("signed_out")
  expect(agyKind("Error 429, Message: Resource has been exhausted reason:QUOTA_EXHAUSTED, Status: RESOURCE_EXHAUSTED")).toBe("limit")
  expect(agyKind("RESOURCE_EXHAUSTED (code 429): too many requests")).toBe("limit")
  expect(agyKind("⚠ Individual quota reached. Please upgrade your subscription to increase your limits. Resets in 47h32m52s.")).toBe("limit")
  expect(agyKind("dial tcp: lookup cloudcode-pa.googleapis.com: no such host")).toBe("offline")
  expect(agyKind("connect: connection refused")).toBe("offline")
  expect(agyKind("messages.3.content.1.thinking.signature: Field required")).toBe("unknown")
})

test("agy reset time", () => {
  const now = Date.parse("2026-12-10T10:00:00Z")
  expect(agyResetsAt("reason:QUOTA_EXHAUSTED quotaResetTimeStamp:2026-12-11T00:00:00Z]", now)).toBe("2026-12-11T00:00:00.000Z")
  expect(agyResetsAt("quotaResetDelay:1h30m ", now)).toBe("2026-12-10T11:30:00.000Z")
  expect(agyResetsAt("retryDelay:45s ", now)).toBe("2026-12-10T10:00:45.000Z")
  expect(agyResetsAt("Resets in 2h.", now)).toBe("2026-12-10T12:00:00.000Z")
  expect(agyResetsAt("increase your limits. Resets in 47h32m52s.", now)).toBe("2026-12-12T09:32:52.000Z")
  expect(agyResetsAt("nothing here", now)).toBeNull()
})
