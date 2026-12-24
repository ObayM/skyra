import { requireNativeModule } from "expo"
import Storage from "expo-sqlite/kv-store"
import { useEffect, useMemo, useState } from "react"
import { AppState } from "react-native"
import { fetch, server } from "../account"
import { useLook } from "../theme"
import { shelf } from "./shelf"
import { openUpdates } from "./updates"
import { wordsIn } from "./words"

const native = requireNativeModule<{ build(): number; version(): string; onFreeWifi(): boolean }>("SkyraUpdate")
const memory = { read: () => Storage.getItemSync("update"), write: (text: string) => Storage.setItemSync("update", text) }

export const appVersion = native.version
export const onFreeWifi = native.onFreeWifi
export const useUpdateWords = () => wordsIn(useLook().language)

export type Updates = ReturnType<typeof useUpdates>

export function useUpdates(token: string) {
  const updates = useMemo(() => openUpdates({ build: native.build(), server, token, fetch, onFreeWifi: native.onFreeWifi, shelf, memory }), [token])
  const [update, setUpdate] = useState(updates.update)

  useEffect(() => {
    const leave = updates.watch(setUpdate)
    updates.check()
    const active = AppState.addEventListener("change", phase => void (phase === "active" && updates.check()))
    return () => {
      leave()
      active.remove()
    }
  }, [updates])

  return { update, check: () => updates.check(true), install: updates.install }
}
