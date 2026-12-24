import { useEffect, type RefObject } from "react"

const SCROLLERS = ".wide, .math-display, .scroll-quiet"

export function useWide(area: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const root = area.current!
    const measure = () => root.querySelectorAll<HTMLElement>(SCROLLERS).forEach(mark)
    const scrolled = (event: Event) => {
      const element = event.target as HTMLElement
      if (element.matches(SCROLLERS)) mark(element)
    }
    const watch = new ResizeObserver(measure)
    watch.observe(root.firstElementChild!)
    root.addEventListener("scroll", scrolled, { capture: true, passive: true })
    return () => {
      watch.disconnect()
      root.removeEventListener("scroll", scrolled, { capture: true })
    }
  }, [area])
}

function mark(element: HTMLElement) {
  const room = element.scrollWidth - element.clientWidth
  const from = Math.abs(element.scrollLeft)
  const [start, end] = getComputedStyle(element).direction === "rtl" ? ["right", "left"] : ["left", "right"]
  const sides = [room > 1 && from > 1 && start, room > 1 && from < room - 1 && end].filter(Boolean)
  element.dataset.more = sides.join(" ")
}
