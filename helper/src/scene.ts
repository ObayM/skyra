const limn = () => import(process.env.LIMN ?? new URL("../../../limn/dist/index.js", import.meta.url).href)

// Mirrors what limn/render-qt draws: kindOf in objects.cpp, the spaces in LimnScene::load, the controls in parseControls.
const draws = {
  spaces: ["plane", "numberline", "space3"],
  objects: [
    "curve", "area", "line", "circle", "polygon", "rect", "vector", "arc", "point", "label", "atom",
    "angle", "dimension", "brace", "callout", "slope", "highlight", "tube",
    "point3", "segment3", "polygon3", "plane3", "label3", "arc3", "image",
  ],
  controls: ["slider", "stepper", "toggle", "button"],
}

type Compiled = { scene: any } | { error: string }

function undrawable(scene: any) {
  const found = new Set<string>()
  if (!draws.spaces.includes(scene.space?.type)) found.add(`scene ${scene.space?.type}`)
  for (const o of scene.objects ?? []) {
    if (!draws.objects.includes(o.type)) found.add(o.type)
    if (o.ghost) found.add("ghost")
    if (o.trace) found.add("trace")
    if (o.type === "image" && !o.src.startsWith("data:image/")) found.add("image from a link or path")
  }
  for (const c of scene.controls ?? []) if (!draws.controls.includes(c.as)) found.add(c.as)
  for (const v of Object.values<any>(scene.state ?? {})) {
    if (v.clock !== undefined) found.add("clock")
    if (v.type === "enum") found.add("choice")
  }
  return [...found]
}

export async function compileScene(source: string): Promise<Compiled> {
  const { compile, CompileError, formatCompileError } = await limn()
  let scene
  try {
    scene = compile(source)
  } catch (error) {
    if (error instanceof CompileError) return { error: formatCompileError(source, error) }
    throw error
  }
  const missing = undrawable(scene)
  if (missing.length) return { error: `Skyra can't draw these yet: ${missing.join(", ")}. Rewrite the scene without them and call show_scene again.` }
  return { scene }
}
