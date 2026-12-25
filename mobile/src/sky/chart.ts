import { starsIn, type Group, type SkyLesson, type SkyStar } from "./groups"
import { arrange, boundsOf, type Arranged, type Box, type LessonBox } from "./layout"
import { areaHeight, areaWidth, hash, shape } from "./shape"

export type ChartStar = { star: SkyStar; x: number; y: number; size: number; sparkle: boolean; opacity: number; twinkles: boolean }
export type Speck = { lesson: string | null; x: number; y: number; size: number; opacity: number }
export type ChartLine = { x: number; y: number; length: number; angle: number; opacity: number }
export type Place = { text: string; group: string; weight: number; x: number; y: number }
export type ChartLesson = Place & { id: string; area: Box }
export type Chart = { width: number; height: number; bounds: Box; stars: ChartStar[]; specks: Speck[]; lines: ChartLine[]; subjects: Place[]; lessons: ChartLesson[] }

const twinkling = 6
const extraSize = (kind: number) => 2.2 + kind * 0.8

let arranged: { key: string; plan: Arranged } | null = null

const namesOf = (stars: SkyStar[]) => stars.map(star => star.skill)
const layoutKey = (groups: Group[]) => JSON.stringify(groups.map(({ id, name, lessons }) => [id, name, lessons.map(lesson => [lesson.id, namesOf(lesson.stars), namesOf(lesson.extras)])]))

function arrangedFor(groups: Group[]): Arranged {
  const key = layoutKey(groups)
  if (arranged?.key !== key) arranged = { key, plan: arrange(groups) }
  const { plan } = arranged
  const lessons = new Map(groups.flatMap(group => group.lessons).map(lesson => [lesson.id, lesson]))
  const extras = new Map([...lessons.values()].flatMap(lesson => lesson.extras).map(star => [star.id, star]))
  return {
    ...plan,
    lessons: plan.lessons.map(box => ({ ...box, lesson: lessons.get(box.lesson.id)! })),
    extras: plan.extras.map(box => ({ ...box, star: box.star && extras.get(box.star.id)! })),
  }
}

function placedIn({ x, y, w, h, lesson }: LessonBox) {
  const kept = shape(namesOf(lesson.stars)).map((point, i) => ({ ...point, star: lesson.stars[i] })).filter(({ star }) => !star.dropped)
  if (!kept.length) return []
  const area = boundsOf(kept.map(point => ({ x: point.x, y: point.y, w: 0, h: 0 })))
  const fit = Math.min((w - 8) / Math.max(1, area.w), (h - 8) / Math.max(1, area.h), 1.6 * Math.min(w / areaWidth, h / areaHeight))
  return kept.map(point => ({ ...point, x: x + w / 2 + (point.x - area.x - area.w / 2) * fit, y: y + h / 2 + (point.y - area.y - area.h / 2) * fit }))
}

function drawLesson(box: LessonBox, bright: boolean) {
  const placed = placedIn(box)
  const lit = placed.filter(({ star }) => !star.planned)
  const newest = bright ? lit.at(-1) : undefined
  const shown = bright ? 1 : 0.55
  const stars = placed.map((point): ChartStar => {
    const { star, x, y, kind } = point
    if (star.planned) return { star, x, y, size: 7, sparkle: true, opacity: 0.35, twinkles: false }
    const sparkle = point === newest || kind === 3 || star.held
    return { star, x, y, sparkle, size: point === newest ? 12 : sparkle ? 9 : 1.8 + kind, opacity: star.due.length ? shown * 0.45 : shown, twinkles: hash(star.skill) % 13 === 0 }
  })
  const lines = lit.slice(1).map((to, i): ChartLine => {
    const from = lit[i]
    return { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2, length: Math.hypot(to.x - from.x, to.y - from.y), angle: Math.atan2(to.y - from.y, to.x - from.x), opacity: bright ? 0.55 : 0.2 }
  })
  return { stars, lines, area: placed.length ? boundsOf(placed.map(({ x, y }) => ({ x, y, w: 0, h: 0 }))) : { x: box.x + box.w / 2, y: box.y + box.h / 2, w: 0, h: 0 } }
}

const litCount = (lesson: SkyLesson) => starsIn(lesson).filter(star => !star.planned).length

export function chartOf(groups: Group[], last: string): Chart {
  const plan = arrangedFor(groups)
  const drawn = plan.lessons.map(box => ({ box, ...drawLesson(box, box.lesson.id === last) }))
  const extras = plan.extras.map(({ x, y, kind, star }) => ({ x: x + 3, y: y + 3, size: extraSize(kind), star }))
  let twinkles = 0
  const stars = [
    ...drawn.flatMap(lesson => lesson.stars),
    ...extras.flatMap(({ star, ...at }) => (star ? [{ ...at, star, sparkle: false, opacity: star.due.length ? 0.25 : 0.55, twinkles: false }] : [])),
  ].map(star => ({ ...star, twinkles: star.twinkles && twinkles++ < twinkling }))
  return {
    width: plan.width,
    height: plan.height,
    bounds: boundsOf([...plan.lessons, ...plan.extras, ...plan.names]),
    stars,
    lines: drawn.flatMap(lesson => lesson.lines),
    specks: [
      ...drawn.filter(lesson => !lesson.stars.length).map(({ box, area }) => ({ lesson: box.lesson.id, x: area.x, y: area.y, size: 3.2, opacity: box.lesson.id === last ? 0.7 : 0.4 })),
      ...extras.filter(({ star }) => !star).map(({ x, y, size }) => ({ lesson: null, x, y, size, opacity: 0.3 })),
    ],
    subjects: plan.names.map(({ group, text, x, y, w }) => ({
      text,
      group,
      x: x + w / 2,
      y: y - 2,
      weight: plan.lessons.filter(box => box.group === group).reduce((total, box) => total + litCount(box.lesson), 0),
    })),
    lessons: drawn.map(({ box, area }) => ({
      id: box.lesson.id,
      text: box.lesson.title,
      group: box.group,
      weight: box.lesson.id === last ? Infinity : litCount(box.lesson),
      x: box.x + box.w / 2,
      y: area.y + area.h,
      area,
    })),
  }
}

export type Spot = { star: SkyStar | null; lesson: string; x: number; y: number }

export function nearest({ stars, specks }: Chart, x: number, y: number, reach: number): Spot | null {
  const spots = [...stars.map(({ star, x, y }) => ({ star, lesson: star.lesson, x, y })), ...specks.flatMap(({ lesson, x, y }) => (lesson ? [{ star: null, lesson, x, y }] : []))]
  let found: Spot | null = null
  let least = reach
  for (const spot of spots) {
    const away = Math.hypot(spot.x - x, spot.y - y)
    if (away <= least) {
      least = away
      found = spot
    }
  }
  return found
}
