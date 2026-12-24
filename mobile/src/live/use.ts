import { useEffect, useMemo } from "react"
import { AppState } from "react-native"
import nacl from "tweetnacl"
import { fetch, readBase64, server, type Account } from "../account"
import type { Store } from "../data/store"
import { openLink, type Socket } from "./link"
import { openLive } from "./live"

type Dial = new (url: string, protocols: undefined, options: { headers: Record<string, string> }) => Socket

const dial = (url: string, headers: Record<string, string>) => new (WebSocket as unknown as Dial)(url, undefined, { headers })

export type Computer = ReturnType<typeof useComputer>

export function useComputer(store: Store, account: Account, language: () => string) {
  const computer = useMemo(() => {
    const link = openLink({ server, account, nacl, dial, fetch })
    return { link, live: openLive({ store, link, language, readFile: readBase64 }) }
  }, [account.token])

  useEffect(() => {
    const { live } = computer
    live.foreground()
    const change = AppState.addEventListener("change", phase => {
      if (phase === "active") live.foreground()
      else if (phase === "background") live.background()
    })
    return () => {
      change.remove()
      live.close()
    }
  }, [computer])

  return computer
}
