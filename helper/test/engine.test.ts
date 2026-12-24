import { expect, test } from "bun:test"
import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"

const app = join(import.meta.dir, "../../app")
const missing = /\bObject\.(fromEntries|groupBy|hasOwn)\b|\bPromise\.(allSettled|any|withResolvers)\b|\.(at|flat|flatMap|findLast|findLastIndex|toSorted|toReversed|with|replaceAll|matchAll|trimStart|trimEnd|isWellFormed)\(/

test("the app only calls functions Qt's JavaScript engine has", () => {
  const files = readdirSync(app).filter(name => /\.(qml|mjs|js)$/.test(name))
  const found = files.flatMap(name => readFileSync(join(app, name), "utf8").split("\n").flatMap((line, at) => (missing.test(line) ? [`${name}:${at + 1} ${line.trim()}`] : [])))
  expect(found).toEqual([])
})
