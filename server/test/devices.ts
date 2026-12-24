import { serve } from "../main.ts"

type Options = Partial<Parameters<typeof serve>[0]>

export function startServer(options: Options = {}) {
  const clock = { at: 1_000_000 }
  const { server } = serve({ db: ":memory:", secret: "test", port: 0, mail: async () => {}, newCode: () => "123456", now: () => clock.at, ...options })
  const url = (path: string) => `http://localhost:${server.port}${path}`
  const call = async (method: string, path: string, body?: object, token?: string) => {
    const response = await fetch(url(path), { method, headers: token ? { authorization: `Bearer ${token}` } : {}, ...(body ? { body: JSON.stringify(body) } : {}) })
    return { status: response.status, body: await response.json() }
  }
  const signIn = async (email: string, device = "laptop") => {
    await call("POST", "/v1/code", { email })
    const { token } = (await call("POST", "/v1/verify", { email, code: "123456", device })).body
    const { computers } = (await call("GET", "/v1/me", undefined, token)).body
    return { token: token as string, id: computers.find((computer: { current: boolean }) => computer.current).id as string }
  }
  return { server, clock, url, call, signIn }
}
