import { useEffect, useRef } from "react"
import { BackHandler } from "react-native"

export function useBack(active: boolean, back: () => void) {
  const latest = useRef(back)
  latest.current = back
  useEffect(() => {
    if (!active) return
    const listener = BackHandler.addEventListener("hardwareBackPress", () => {
      latest.current()
      return true
    })
    return () => listener.remove()
  }, [active])
}
