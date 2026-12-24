import { useEffect, useState } from "react"
import { useExclusiveGestures, usePanGesture, usePinchGesture, useSimultaneousGestures, useTapGesture } from "react-native-gesture-handler"
import { cancelAnimation, Easing, useAnimatedReaction, useAnimatedStyle, useSharedValue, withDecay, withTiming } from "react-native-reanimated"
import { scheduleOnRN } from "react-native-worklets"
import { pinched, rangeOf, shifted, stretched, wholeSky, within, zoomed, zoomRange, type Camera, type Range, type Size } from "./camera"
import type { Box } from "./layout"

type Options = { area: Box; canvas: Size; view: Size; motion: boolean; onTap: (x: number, y: number, scale: number) => void }

const ease = Easing.bezier(0.3, 0.9, 0.3, 1)
const slow = 40
const afterPinch = 120

export function useCamera({ area, canvas: { width, height }, view, motion, onTap }: Options) {
  const start = wholeSky(area, view)
  const scales = zoomRange(area, view)
  const x = useSharedValue(start.x)
  const y = useSharedValue(start.y)
  const scale = useSharedValue(start.scale)
  const covered = useSharedValue(0)
  const speed = useSharedValue({ x: 0, y: 0 })
  const pinch = useSharedValue({ x: 0, y: 0, at: 0 })
  const [near, setNear] = useState(false)

  const across = (at: number) => {
    "worklet"
    return rangeOf(area.x, area.w, at, view.width)
  }
  const down = (at: number) => {
    "worklet"
    return rangeOf(area.y, area.h, at, view.height, covered.value)
  }

  const shown = (): Camera => {
    "worklet"
    return { scale: scale.value, x: stretched(x.value, across(scale.value), view.width), y: stretched(y.value, down(scale.value), view.height) }
  }

  const travel = (to: Camera, duration = 320) => {
    "worklet"
    const config = { duration: motion ? duration : 0, easing: ease }
    x.value = withTiming(to.x, config)
    y.value = withTiming(to.y, config)
    scale.value = withTiming(to.scale, config)
  }

  const zoomTo = (to: number, focalX: number, focalY: number) => {
    "worklet"
    const from = shown()
    travel({ scale: to, x: within(zoomed(from.x, focalX, from.scale, to), across(to)), y: within(zoomed(from.y, focalY, from.scale, to), down(to)) })
  }

  const glide = (value: typeof x, velocity: number, range: Range) => {
    "worklet"
    const edge = within(value.value, range)
    if (Math.abs(edge - value.value) > 0.5) value.value = withTiming(edge, { duration: motion ? 260 : 0, easing: ease })
    else if (motion && Math.abs(velocity) > slow && range.least < range.most) value.value = withDecay({ velocity, clamp: [range.least, range.most], rubberBandEffect: true })
  }

  const settle = () => {
    "worklet"
    const to = within(scale.value, scales)
    if (Math.abs(to - scale.value) > 0.001) zoomTo(to, pinch.value.x, pinch.value.y)
    else {
      const thrown = Date.now() - pinch.value.at > afterPinch
      glide(x, thrown ? speed.value.x : 0, across(to))
      glide(y, thrown ? speed.value.y : 0, down(to))
    }
    speed.value = { x: 0, y: 0 }
  }

  const whole = () => {
    "worklet"
    travel(wholeSky(area, view), 420)
  }

  const panning = usePanGesture({
    minDistance: 6,
    onBegin: () => {
      "worklet"
      cancelAnimation(x)
      cancelAnimation(y)
      cancelAnimation(scale)
      speed.value = { x: 0, y: 0 }
    },
    onUpdate: event => {
      "worklet"
      x.value += event.changeX
      y.value += event.changeY
    },
    onDeactivate: event => {
      "worklet"
      speed.value = { x: event.velocityX, y: event.velocityY }
    },
    onFinalize: () => {
      "worklet"
      settle()
    },
  })

  const pinching = usePinchGesture({
    onUpdate: ({ scaleChange, focalX, focalY }) => {
      "worklet"
      const from = scale.value
      const to = pinched(from, scaleChange, scales)
      x.value = zoomed(x.value, focalX, from, to)
      y.value = zoomed(y.value, focalY, from, to)
      scale.value = to
      pinch.value = { x: focalX, y: focalY, at: Date.now() }
    },
  })

  const twice = useTapGesture({
    numberOfTaps: 2,
    maxDelay: 220,
    maxDistance: 24,
    onActivate: event => {
      "worklet"
      if (scale.value > scales.most * 0.98) whole()
      else zoomTo(Math.min(scales.most, scale.value * 2.2), event.x, event.y)
    },
  })

  const once = useTapGesture({
    maxDistance: 10,
    onActivate: event => {
      "worklet"
      const at = shown()
      scheduleOnRN(onTap, (event.x - at.x) / at.scale, (event.y - at.y) / at.scale, at.scale)
    },
  })

  const gesture = useSimultaneousGestures(panning, pinching, useExclusiveGestures(twice, once))

  const style = useAnimatedStyle(() => {
    const at = shown()
    return { transform: [{ translateX: at.x + ((at.scale - 1) * width) / 2 }, { translateY: at.y + ((at.scale - 1) * height) / 2 }, { scale: at.scale }] }
  })

  useAnimatedReaction(() => scale.value > scales.least * 1.05, (now, before) => {
    if (now !== before) scheduleOnRN(setNear, now)
  })

  useEffect(() => {
    if (!near) travel(wholeSky(area, view), 0)
  }, [area.x, area.y, area.w, area.h])

  useEffect(() => travel(wholeSky(area, view), 0), [view.width, view.height])

  return {
    gesture,
    style,
    scale,
    near,
    whole,
    show(spot: { x: number; y: number }, below: number) {
      covered.value = below
      const at = scale.value
      travel({ scale: at, x: shifted(x.value, spot.x * at, view.width, 40), y: shifted(y.value, spot.y * at, view.height - below, 40) })
    },
    uncover() {
      covered.value = 0
      settle()
    },
  }
}
