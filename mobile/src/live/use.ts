import { useEffect, useMemo } from "react"
import { AppState, Linking } from "react-native"
import nacl from "tweetnacl"
import { craft, fetch, mathlyOrigin, readBase64, server, vault, type Account } from "../account"
import { openCellar, reader } from "../cellar"
import type { Store } from "../data/store"
import { onFreeWifi } from "../update"
import { openBooks } from "./books"
import { openKeyRing, type Teacher } from "./key"
import { openLibrary } from "./library"
import { openLink, type Socket } from "./link"
import { openLive } from "./live"

type Dial = new (url: string, protocols: undefined, options: { headers: Record<string, string> }) => Socket

const dial = (url: string, headers: Record<string, string>) => new (WebSocket as unknown as Dial)(url, undefined, { headers })
const load = (): Teacher => require("../../pocket/dist/pocket")

export type Computer = ReturnType<typeof useComputer>

export function useComputer(store: Store, account: Account, language: () => string) {
  const computer = useMemo(() => {
    const link = openLink({ server, account, nacl, dial, fetch })
    const library = openLibrary({ store, vault, craft, origin: mathlyOrigin, browse: url => void Linking.openURL(url) })
    const keys = openKeyRing({ store, vault, mathly: library.mathly, shelf: openBooks({ store, cellar: openCellar(account.token), reader, onFreeWifi }), load })
    link.onHeard(message => {
      if (message.type !== "key") return
      void keys.receive(message)
      link.post({ type: "key_kept" })
    })
    return { link, keys, library, live: openLive({ store, link, language, readFile: readBase64, spare: keys.spare }) }
  }, [account.token])

  useEffect(() => {
    const { live, library } = computer
    const cameBack = (url?: string | null) => void (url && library.cameBack(url))
    Linking.getInitialURL().then(cameBack)
    const link = Linking.addEventListener("url", ({ url }) => cameBack(url))
    live.foreground()
    const change = AppState.addEventListener("change", phase => {
      if (phase === "active") live.foreground()
      else if (phase === "background") live.background()
    })
    return () => {
      change.remove()
      link.remove()
      live.close()
    }
  }, [computer])

  return computer
}
