import { afterEach, expect, test } from "bun:test"
import { type Google, serve } from "../main.ts"

const running: { stop: () => void }[] = []
afterEach(() => running.splice(0).forEach(server => server.stop()))

function start(google?: Google) {
  const { server } = serve({ db: ":memory:", secret: "test", port: 0, mail: async () => {}, newCode: () => "123456", google })
  running.push(server)
  return async (method: string, path: string, body?: object, token?: string) => {
    const response = await fetch(`http://localhost:${server.port}${path}`, {
      method,
      headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    })
    return { status: response.status, body: await response.json() }
  }
}

const google: Google = {
  client: "client-id",
  auth: "https://accounts.example/auth",
  exchange: async (code, verifier, redirect) => (code === "good" && verifier === "v" && redirect === "http://127.0.0.1:5000/" ? "Learner@Example.com" : null),
}

test("google says where to sign in, and its code signs in to the same account as the email", async () => {
  const call = start(google)
  expect((await call("GET", "/v1/google")).body).toEqual({ client: "client-id", auth: "https://accounts.example/auth" })
  const signed = await call("POST", "/v1/google", { code: "good", verifier: "v", redirect: "http://127.0.0.1:5000/", device: "laptop" })
  expect(signed).toEqual({ status: 200, body: { token: expect.any(String), email: "learner@example.com" } })
  await call("POST", "/v1/code", { email: "learner@example.com" })
  const emailed = await call("POST", "/v1/verify", { email: "learner@example.com", code: "123456", device: "desktop" })
  expect((await call("GET", "/v1/me", undefined, emailed.body.token)).body.computers).toHaveLength(2)
})

test("a refused code, a redirect off this computer, or no google set up is refused", async () => {
  const call = start(google)
  expect(await call("POST", "/v1/google", { code: "bad", verifier: "v", redirect: "http://127.0.0.1:5000/" })).toEqual({ status: 400, body: { error: "google_failed" } })
  expect(await call("POST", "/v1/google", { code: "good", verifier: "v", redirect: "https://evil.example/" })).toEqual({ status: 400, body: { error: "bad_request" } })
  const without = start()
  expect(await without("GET", "/v1/google")).toEqual({ status: 404, body: { error: "no_google" } })
})
