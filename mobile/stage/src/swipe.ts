import { useEffect, useRef, type RefObject } from "react"
import { follow, type Swipe } from "./follow"

export function useSwipe(area: RefObject<HTMLElement | null>, swipe: Swipe) {
  const latest = useRef(swipe)
  latest.current = swipe
  useEffect(() => follow(area.current!, latest), [area])
}
