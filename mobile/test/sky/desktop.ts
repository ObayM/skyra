import { readFileSync } from "node:fs"
import { join } from "node:path"

const read = (name: string) => readFileSync(join(import.meta.dir, "../../../app", name), "utf8")

function functionsIn(qml: string, names: string[]) {
  return names.map(name => {
    const from = qml.indexOf(`    function ${name}(`)
    if (from < 0) throw new Error(`the desktop no longer has ${name}`)
    return qml.slice(from, qml.indexOf("\n    }\n", from) + 7)
  }).join("\n")
}

type Placed = { x: number; y: number; w: number; h: number; lesson?: { id: string }; kind?: number; text?: string }
type Plan = { lessons: Placed[]; extras: Placed[]; names: Placed[] }
type DesktopGroup = { id: string; name: string; lessons: { id: string; stars: { skill: string }[] }[]; extras: { skill: string }[] }

const sky = functionsIn(read("Sky.qml"), ["key", "hash", "random", "fits", "room", "turnsBack", "crosses", "spot", "shape"])
const open = functionsIn(read("OpenSky.qml"), ["overlaps", "bounds", "clusterOf", "place", "layout", "arrange"])

export const Sky = new Function(`const areaWidth = 252, areaHeight = 92\n${sky}\nreturn { hash, random, shape }`)() as {
  shape(skills: string[]): { skill: string; u: number; v: number; kind: number }[]
}
export const arrangeOnDesktop = new Function("Sky", "groups", "width", "height", `${open}\nreturn arrange(width, height)`) as (sky: typeof Sky, groups: DesktopGroup[], width: number, height: number) => Plan
