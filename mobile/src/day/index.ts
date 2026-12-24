import { useEffect, useReducer, useRef } from "react"
import { AppState, Linking, PermissionsAndroid, Platform } from "react-native"
import type { Store } from "../data/store"
import { dailyLimit, today } from "../session"
import { useLook } from "../theme"
import { daysFor } from "./days"
import { native } from "./native"
import { wordsIn } from "./words"

const settled = 1000
const sixInTheEvening = 18 * 60

export const useDayWords = () => wordsIn(useLook().language)
export const forgetDays = () => native.save(null)

export function useDays(store: Store) {
  const { language } = useLook()
  const filled = store.remote.filled()

  useEffect(() => {
    if (!filled) return
    let timer: ReturnType<typeof setTimeout> | undefined
    const save = () => {
      clearTimeout(timer)
      native.save(daysFor(store.cards(), dailyLimit(store), today(), language))
    }
    const changed = () => {
      if (AppState.currentState !== "active") return save()
      clearTimeout(timer)
      timer = setTimeout(save, settled)
    }
    save()
    const leave = [store.watch("card", changed), store.watch("setting", changed)]
    const moved = AppState.addEventListener("change", save)
    return () => {
      clearTimeout(timer)
      leave.forEach(stop => stop())
      moved.remove()
    }
  }, [store, language, filled])
}

export function useReviewLink(onReview: () => void) {
  const review = useRef(onReview)
  useEffect(() => void (review.current = onReview))

  useEffect(() => {
    const follow = (url?: string | null) => {
      if (url && native.took(url)) review.current()
    }
    Linking.getInitialURL().then(follow)
    const link = Linking.addEventListener("url", ({ url }) => follow(url))
    return () => link.remove()
  }, [])
}

export function useReminder() {
  const [, redraw] = useReducer((count: number) => count + 1, 0)
  const minutes = native.reminder()

  useEffect(() => {
    const moved = AppState.addEventListener("change", redraw)
    return () => moved.remove()
  }, [])

  const remindAt = (next: number | null) => {
    native.remindAt(next)
    redraw()
  }

  return {
    minutes,
    blocked: minutes !== null && !native.canNotify(),
    async pick() {
      const picked = await native.pickTime(minutes ?? sixInTheEvening)
      if (picked === null) return
      remindAt(picked)
      if (native.canNotify() || Number(Platform.Version) < 33) return
      await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS)
      redraw()
    },
    turnOff: () => remindAt(null),
    openSettings: () => Linking.openSettings(),
  }
}
