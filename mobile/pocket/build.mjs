import { createRequire } from "node:module"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const here = dirname(fileURLToPath(import.meta.url))
const limn = resolve(process.env.LIMN_DIR ?? join(here, "../../../limn"))
const { build } = createRequire(join(limn, "package.json"))("esbuild")

const onThePhone = {
  name: "on the phone",
  setup({ onResolve }) {
    onResolve({ filter: /^node:/ }, () => ({ path: join(here, "nothing.cjs") }))
    onResolve({ filter: /\/vendor\/agent\.js$/ }, () => ({ path: join(here, "agent.ts") }))
    onResolve({ filter: /^\.\/(limn|languages)\.ts$/ }, ({ path }) => ({ path: join(here, path) }))
  },
}

const { metafile } = await build({
  entryPoints: [join(here, "../../helper/src/pocket.ts")],
  outfile: join(here, "dist/pocket.js"),
  bundle: true,
  minify: true,
  metafile: true,
  format: "cjs",
  platform: "neutral",
  mainFields: ["module", "main"],
  target: "es2017",
  legalComments: "none",
  define: { "process.env.NODE_ENV": '"production"' },
  alias: { limn: join(limn, "src/index.ts"), zod: join(limn, "node_modules/zod") },
  plugins: [onThePhone],
})
if (process.argv.includes("--sizes")) {
  const { bytes, inputs } = Object.values(metafile.outputs)[0]
  console.log(bytes, Object.entries(inputs).map(([path, { bytesInOutput }]) => [bytesInOutput, path]).sort((a, b) => b[0] - a[0]).slice(0, 25))
}
