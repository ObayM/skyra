import { useMemo } from "react"
import Svg, { Path } from "react-native-svg"
import { drawStars, nearest, placeStars } from "../../../app/trail.mjs"
import { useLook } from "../theme"
import type { Step } from "./progress"

type Point = { lesson: Step; chapter: number; x: number; y: number }
type Shape = { course: string; steps: Step[]; width: number; height: number; size: number }

export function useTrail({ course, steps, width, height, size }: Shape) {
  const flipped = useLook().language === "ar"
  const points = useMemo<Point[]>(() => placeStars(course, steps, { width, height, size, flipped }), [course, steps, width, height, size, flipped])
  return { points, at: (x: number, y: number) => (nearest(points, x, y, 32) as Point | null)?.lesson.id ?? "" }
}

export function Trail({ points, width, height, size, picked }: Omit<Shape, "course" | "steps"> & { points: Point[]; picked?: string }) {
  const { colors } = useLook()
  const paths = useMemo(() => drawStars(points, size), [points, size])
  const marked = points.find(({ lesson }) => lesson.id === picked)
  return (
    <Svg width={width} height={height}>
      <Path d={paths.lines} stroke={colors.text} strokeOpacity={0.16} fill="none" />
      <Path d={paths.litLines} stroke={colors.text} strokeOpacity={0.45} fill="none" />
      <Path d={paths.stars} fill={colors.faint} />
      <Path d={paths.litStars} fill={colors.text} />
      {marked ? <Path d={drawStars([{ ...marked, lesson: { done: true } }], size * 1.7).litStars} fill={colors.text} /> : null}
    </Svg>
  )
}
