export type Star = { skill: string; chat?: string; sky?: string }
export type Chat = { id: string; subject?: string; plan?: { concepts: { name: string; dropped?: boolean }[] }; archived?: boolean; created?: string; updated?: string }
export type Subject = { id: string; name: string; created?: string }

type LessonStar = { skill: string; planned: boolean; dropped?: boolean }
type Lesson = { id: string; started: string; stars: LessonStar[] }
type Group = { id: string; name: string; lessons: Lesson[]; extras: { skill: string }[] }
type Box = { x: number; y: number; w: number; h: number; lesson?: Lesson; kind?: number; hint?: boolean }
type Point = { x: number; y: number }

const areaWidth = 252
const areaHeight = 92

const key = (skill: string) => skill.trim().toLowerCase().replace(/\s+/g, " ")
const lessonOf = (star: Star) => star.chat || (star.sky ?? "").replace(/^free:/, "")

export function hash(text: string) {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

function random(seed: number) {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function fits(x: number, y: number, placed: Point[], gap: number) {
  if (x < 0 || y < 0 || x > areaWidth || y > areaHeight) return false
  if ((x < 90 && y < 36) || (x > 218 && y < 38)) return false
  return placed.every(p => Math.hypot(p.x - x, p.y - y) >= gap)
}

const room = (x: number, y: number, placed: Point[]) => placed.reduce((least, p) => Math.min(least, Math.hypot(p.x - x, p.y - y)), 60)

function turnsBack(placed: Point[], x: number, y: number) {
  const last = placed[placed.length - 1], before = placed[placed.length - 2]
  if (!before) return false
  const ax = last.x - before.x, ay = last.y - before.y, bx = x - last.x, by = y - last.y
  return (ax * bx + ay * by) / Math.hypot(ax, ay) / Math.hypot(bx, by) < -0.3
}

function crosses(from: Point, x: number, y: number, placed: Point[]) {
  const side = (a: Point, b: Point, c: Point) => Math.sign((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x))
  const to = { x, y }
  for (let i = 1; i < placed.length - 1; i++) {
    const a = placed[i - 1], b = placed[i]
    if (side(from, to, a) !== side(from, to, b) && side(a, b, from) !== side(a, b, to)) return true
  }
  return false
}

function spot(next: () => number, placed: Point[]): Point {
  const last = placed[placed.length - 1]
  if (!last) return { x: 10 + next() * 70, y: 50 + next() * 38 }
  let best: (Point & { space?: number; reach?: number }) | null = null
  for (let i = 0; i < 24; i++) {
    const angle = next() * 2 * Math.PI
    const reach = 26 + next() * 30
    const x = last.x + Math.cos(angle) * reach
    const y = last.y + Math.sin(angle) * reach * 0.7
    const space = room(x, y, placed)
    if (fits(x, y, placed, 16) && !turnsBack(placed, x, y) && !crosses(last, x, y, placed) && (!best || space > best.space!)) best = { x, y, space }
  }
  for (let i = 0; !best && i < 2; i++) {
    for (let k = 0; k < 120; k++) {
      const x = next() * areaWidth
      const y = next() * areaHeight
      const reach = Math.hypot(x - last.x, y - last.y)
      if (fits(x, y, placed, i ? 8 : 16) && (i || !crosses(last, x, y, placed)) && (!best || reach < best.reach!)) best = { x, y, reach }
    }
  }
  return best ?? { x: next() * areaWidth, y: 40 + next() * (areaHeight - 40) }
}

function shape(skills: string[]) {
  const placed: (Point & { kind: number })[] = []
  for (const skill of skills) {
    const next = random(hash(key(skill)))
    const kindRoll = next()
    const at = spot(next, placed)
    placed.push({ x: at.x, y: at.y, kind: kindRoll < 0.12 ? 3 : kindRoll < 0.5 ? 2 : 1 })
  }
  return placed
}

export function groupsOf(chats: Chat[], stars: Star[], subjects: Subject[]) {
  const earnedIn = (chat: Chat) => stars.filter(star => lessonOf(star) === chat.id)
  const earned = (chat: string, skill: string) => stars.some(star => lessonOf(star) === chat && key(star.skill) === key(skill))
  const inPlan = (chat: Chat, skill: string) => chat.plan!.concepts.some(concept => !concept.dropped && key(concept.name) === key(skill))
  const lessonFrom = (chat: Chat): Lesson => ({
    id: chat.id,
    started: chat.created || chat.updated || "",
    stars: chat.plan
      ? chat.plan.concepts.map(concept => ({ skill: concept.name, planned: !earned(chat.id, concept.name), dropped: !!concept.dropped }))
      : earnedIn(chat).map(star => ({ skill: star.skill, planned: false })),
  })
  const extrasOf = (list: Chat[]) => list.filter(chat => chat.plan).flatMap(chat => earnedIn(chat).filter(star => !inPlan(chat, star.skill)).map(star => ({ skill: star.skill })))
  const byNewest = (a: Chat, b: Chat) => (b.updated ?? "").localeCompare(a.updated ?? "")
  const byStart = (a: Lesson, b: Lesson) => a.started.localeCompare(b.started)
  const all = chats.slice().sort(byNewest)
  const lit = new Set(stars.map(lessonOf))
  const shown = all.filter(chat => !chat.archived || lit.has(chat.id))
  const usedAt = (subject: Subject) => all.find(chat => chat.subject === subject.id && !chat.archived)?.updated ?? subject.created ?? ""
  const groups: Group[] = subjects
    .slice()
    .sort((a, b) => usedAt(b).localeCompare(usedAt(a)))
    .map(subject => ({
      id: subject.id,
      name: subject.name,
      lessons: shown.filter(chat => chat.subject === subject.id).map(lessonFrom).sort(byStart),
      extras: extrasOf(shown.filter(chat => chat.subject === subject.id)),
    }))
  const known = new Set(subjects.map(subject => subject.id))
  const free = shown.filter(chat => !chat.subject || !known.has(chat.subject))
  if (free.length) groups.push({ id: "", name: "Free study", lessons: free.map(lessonFrom).sort(byStart), extras: [] })
  return groups
}

const overlaps = (box: Box, boxes: Box[], gap: number) =>
  boxes.some(b => box.x - gap < b.x + b.w && b.x - gap < box.x + box.w && box.y - gap < b.y + b.h && b.y - gap < box.y + box.h)

function bounds(boxes: Box[]): Box {
  const x = Math.min(...boxes.map(b => b.x)), y = Math.min(...boxes.map(b => b.y))
  return { x, y, w: Math.max(...boxes.map(b => b.x + b.w)) - x, h: Math.max(...boxes.map(b => b.y + b.h)) - y }
}

function clusterOf(group: Group, size: number) {
  const next = random(hash(group.id || "free study"))
  const turn = next() * 2 * Math.PI
  const boxes: Box[] = []
  for (const lesson of group.lessons) {
    const w = size * Math.min(1, 0.4 + 0.075 * lesson.stars.length), h = Math.max(32, w * 0.42)
    for (let t = 0; t < 3000; t++) {
      const angle = turn + t * 0.45
      const box = { x: Math.cos(angle) * t * 2.4 - w / 2, y: Math.sin(angle) * t - h / 2, w, h }
      if (!overlaps(box, boxes, size * 0.1)) {
        boxes.push({ lesson, ...box })
        break
      }
    }
  }
  const core = bounds(boxes.length ? boxes : [{ x: 0, y: -20, w: 0, h: 14 }])
  const mid = core.x + core.w / 2
  const name = { x: mid - group.name.length * 3.6 - 6, y: core.y + core.h + 2, w: group.name.length * 7.2 + 12, h: 20 }
  const extras: Box[] = boxes.length ? [] : [{ x: mid - 3, y: core.y - 3, w: 6, h: 6, kind: 1, hint: true }]
  for (const extra of group.extras) {
    const roll = random(hash(extra.skill))
    for (let i = 0; i < 40; i++) {
      const angle = roll() * 2 * Math.PI
      const out = 8 + roll() * 16
      const spot = { x: mid + Math.cos(angle) * (core.w / 2 + out) - 3, y: core.y + core.h / 2 + Math.sin(angle) * (core.h / 2 + out * 0.6) - 3, w: 6, h: 6, kind: Math.floor(roll() * 2), hint: false }
      if (!overlaps(spot, boxes.concat(extras, [name]), 6)) {
        extras.push(spot)
        break
      }
    }
  }
  return { id: group.id || "free study", boxes, extras, bounds: bounds(boxes.concat(extras, [name])) }
}

type Cluster = ReturnType<typeof clusterOf>

function place(clusters: Cluster[], w: number, seed: number, width: number, height: number) {
  const filled = clusters.reduce((sum, cluster) => sum + cluster.bounds.w * cluster.bounds.h, 0) / (width * height)
  const spread = Math.max(0.5, Math.min(1, Math.sqrt(filled) * 1.8))
  const placed: { cluster: Cluster; x: number; y: number; rect: Box; dx: number; dy: number }[] = []
  for (const cluster of clusters) {
    const b = cluster.bounds
    const next = random(hash(cluster.id) + seed * 7919)
    let wish: (Point & { room: number }) | null = null
    for (let i = 0; i < 24; i++) {
      const x = width / 2 + (next() - 0.5) * Math.max(0, width * spread - b.w)
      const y = height / 2 + (next() - 0.5) * Math.max(0, height * spread - b.h)
      const room = placed.reduce((least, p) => Math.min(least, Math.hypot(p.x - x, (p.y - y) * 1.6)), 1e9)
      if (!wish || room > wish.room) wish = { x, y, room }
    }
    let spot: (Point & { rect: Box }) | null = null
    for (let t = 0; t < 2000 && !spot; t++) {
      const x = wish!.x + Math.cos(t * 0.5) * t * 1.4, y = wish!.y + Math.sin(t * 0.5) * t * 0.8
      const rect = { x: x - b.w / 2, y: y - b.h / 2, w: b.w, h: b.h }
      if (rect.x >= 0 && rect.y >= 0 && rect.x + rect.w <= width && rect.y + rect.h <= height && !overlaps(rect, placed.map(p => p.rect), w * 0.5)) spot = { x, y, rect }
    }
    if (!spot) return null
    placed.push({ cluster, x: spot.x, y: spot.y, rect: spot.rect, dx: spot.rect.x - b.x, dy: spot.rect.y - b.y })
  }
  return placed
}

function layout(groups: Group[], w: number, width: number, height: number) {
  const clusters = groups.map(group => clusterOf(group, w)).sort((a, b) => b.bounds.w * b.bounds.h - a.bounds.w * a.bounds.h)
  for (let seed = 0; seed < 8; seed++) {
    const placed = place(clusters, w, seed, width, height)
    if (!placed) continue
    const moved = (p: (typeof placed)[number], box: Box) => ({ ...box, x: box.x + p.dx, y: box.y + p.dy })
    return { lessons: placed.flatMap(p => p.cluster.boxes.map(box => moved(p, box))), extras: placed.flatMap(p => p.cluster.extras.map(box => moved(p, box))) }
  }
  return null
}

function arrange(groups: Group[], width: number, height: number) {
  const count = groups.reduce((n, group) => n + Math.max(1, group.lessons.length), 0)
  let w = Math.max(72, Math.min(190, Math.sqrt((width * height * 0.2) / Math.max(1, count) / 0.42)))
  for (let i = 0; i < 12; i++, w *= 0.92) {
    const plan = layout(groups, w, width, height)
    if (plan) return plan
  }
  return { lessons: [], extras: [] }
}

const n = (value: number) => Math.round(value * 10) / 10
const sparklePath = "M6 0Q6 6 12 6Q6 6 6 12Q6 6 0 6Q6 6 6 0z"

function sparkle(x: number, y: number, size: number, opacity: number, extra = "") {
  const scale = size / 12
  return `<path d="${sparklePath}" transform="translate(${n(x - size / 2)} ${n(y - size / 2)}) scale(${n(scale * 100) / 100})" opacity="${opacity}"${extra}/>`
}

function drawLesson(box: Box, bright: boolean) {
  const lesson = box.lesson!
  const kept = lesson.stars.filter(star => !star.dropped)
  const points = shape(lesson.stars.map(star => star.skill))
    .filter((_, i) => !lesson.stars[i].dropped)
    .map((point, i) => ({ ...point, skill: kept[i].skill, planned: kept[i].planned }))
  const unlit = !kept.length
  if (unlit) return `<circle cx="${n(box.x + box.w / 2)}" cy="${n(box.y + box.h / 2)}" r="1.6" opacity="${bright ? 0.7 : 0.4}"/>`
  const minX = Math.min(...points.map(p => p.x)), maxX = Math.max(...points.map(p => p.x))
  const minY = Math.min(...points.map(p => p.y)), maxY = Math.max(...points.map(p => p.y))
  const fit = Math.min((box.w - 8) / Math.max(1, maxX - minX), (box.h - 8) / Math.max(1, maxY - minY), 1.6 * Math.min(box.w / areaWidth, box.h / areaHeight))
  const placed = points.map(p => ({ ...p, x: box.x + box.w / 2 + (p.x - (minX + maxX) / 2) * fit, y: box.y + box.h / 2 + (p.y - (minY + maxY) / 2) * fit }))
  const lit = placed.filter(star => !star.planned)
  const newest = bright ? placed.reduce((found, star, i) => (star.planned ? found : i), -1) : -1
  const lines = lit.slice(1).map((star, i) => `M${n(lit[i].x)} ${n(lit[i].y)}L${n(star.x)} ${n(star.y)}`).join("")
  const parts = lines ? [`<path d="${lines}" class="line" stroke-opacity="${bright ? 0.55 : 0.2}"/>`] : []
  placed.forEach((star, i) => {
    const opacity = star.planned ? 0.35 : bright ? 1 : 0.55
    const twinkle = !star.planned && hash(star.skill) % 13 === 0 ? ` class="twinkle" style="animation-delay:${hash(star.skill) % 4000}ms"` : ""
    if (star.planned) parts.push(sparkle(star.x, star.y, 7, opacity))
    else if (i === newest || star.kind === 3) parts.push(sparkle(star.x, star.y, i === newest ? 12 : 9, opacity, twinkle))
    else parts.push(`<circle cx="${n(star.x)}" cy="${n(star.y)}" r="${0.9 + star.kind * 0.5}" opacity="${opacity}"${twinkle}/>`)
  })
  return parts.join("")
}

export function drawSky(groups: Group[], last: string, width: number, height: number) {
  let plan = arrange(groups, width, height)
  for (let i = 0; i < 4 && !plan.lessons.length && groups.some(group => group.lessons.length); i++) plan = arrange(groups, (width *= 1.4), (height *= 1.4))
  const extras = plan.extras.map(box => `<circle cx="${n(box.x + 3)}" cy="${n(box.y + 3)}" r="${(2.2 + box.kind! * 0.8) / 2}" opacity="${box.hint ? 0.3 : 0.55}"/>`)
  const lessons = plan.lessons.map(box => drawLesson(box, box.lesson!.id === last))
  return `<svg viewBox="0 0 ${width} ${height}" role="img" aria-hidden="true">${extras.join("")}${lessons.join("")}</svg>`
}

const style = `html,body{margin:0;background:#000;color:#f5f5f5;font:15px/1.5 Inter,ui-sans-serif,system-ui,sans-serif;-webkit-font-smoothing:antialiased}
main{min-height:100vh;box-sizing:border-box;display:flex;flex-direction:column;padding:28px 32px 24px}
h1{margin:0;font-size:20px;font-weight:600;letter-spacing:-0.01em}
p{margin:2px 0 0;color:#a1a1a1}
.sky{flex:1;display:flex;align-items:center;justify-content:center;padding:24px 0}
.sky>div{width:100%}
svg{display:block;width:100%;height:auto;max-height:calc(100vh - 160px)}
svg circle,svg path{fill:#fff}
svg .line{fill:none;stroke:rgb(185,200,255);stroke-width:.8}
.tall{display:none}
@media (max-aspect-ratio:1/1){.wide{display:none}.tall{display:block}}
@media (max-width:480px){main{padding:20px 16px}}
.twinkle{animation:twinkle 4.8s ease-in-out infinite}
@keyframes twinkle{50%{opacity:.3}}
@media (prefers-reduced-motion:reduce){.twinkle{animation:none}}
footer{color:#6b6b6b;font-size:13px}`

const document = (title: string, body: string, extra = "") =>
  `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title>${extra}<style>${style}</style></head><body><main>${body}</main></body></html>`

export function skyPage(name: string, count: number, groups: Group[], last: string) {
  const stars = count === 1 ? "1 star" : `${count} stars`
  const meta = `<meta property="og:title" content="@${name} on Skyra"><meta property="og:description" content="${stars}">`
  const sky = count ? `<div class="sky"><div class="wide">${drawSky(groups, last, 1100, 620)}</div><div class="tall">${drawSky(groups, last, 360, 640)}</div></div>` : `<div class="sky"><p>No stars yet.</p></div>`
  return document(`@${name} · Skyra`, `<h1>@${name}</h1><p>${stars}</p>${sky}<footer>Skyra</footer>`, meta)
}

export const missingPage = () => document("Skyra", `<div class="sky"><p>There is no public sky here.</p></div><footer>Skyra</footer>`)
