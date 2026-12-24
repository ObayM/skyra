import { copyFileSync, mkdirSync, rmSync, writeFileSync } from "node:fs"
import { createRequire } from "node:module"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"

const here = dirname(fileURLToPath(import.meta.url))
const limn = resolve(process.env.LIMN_DIR ?? join(here, "../../../limn"))
const dist = join(here, "dist")
const { build } = createRequire(join(limn, "package.json"))("esbuild")
const { buildStyles } = await import(pathToFileURL(join(limn, "tools/styles.mjs")))

rmSync(dist, { recursive: true, force: true })
mkdirSync(join(dist, "fonts"), { recursive: true })

await build({
  entryPoints: [join(here, "src/main.tsx")],
  outfile: join(dist, "stage.js"),
  bundle: true,
  minify: true,
  format: "iife",
  target: "chrome111",
  jsx: "automatic",
  define: { "process.env.NODE_ENV": '"production"' },
  alias: {
    limn: join(limn, "src"),
    react: join(limn, "node_modules/react"),
    "react-dom": join(limn, "node_modules/react-dom"),
  },
})

const limnStyles = await buildStyles(join(dist, "limn.css"))
limnStyles.assets.forEach(({ path, contents }) => writeFileSync(path, contents))
const own = await build({
  entryPoints: [join(here, "src/stage.css")],
  outfile: join(dist, "stage.css"),
  bundle: true,
  minify: true,
  write: false,
  target: "chrome111",
  assetNames: "fonts/[name]-[hash]",
  loader: { ".ttf": "file" },
})
const sheet = own.outputFiles.find(({ path }) => path.endsWith(".css"))
own.outputFiles.filter(file => file !== sheet).forEach(({ path, contents }) => writeFileSync(path, contents))
writeFileSync(join(dist, "stage.css"), limnStyles.css + sheet.text)

copyFileSync(join(here, "index.html"), join(dist, "index.html"))
