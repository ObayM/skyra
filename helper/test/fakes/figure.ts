import { appendFileSync, writeFileSync } from "node:fs"

const args = process.argv.slice(2)
const value = (flag: string) => (args.includes(flag) ? args[args.indexOf(flag) + 1] : "")
appendFileSync(process.env.FAKE_FIGURE_LOG!, JSON.stringify(args) + "\n")
if (args.at(-1)!.endsWith("broken.pdf")) {
  console.error("the PDF could not be opened")
  process.exit(1)
}
writeFileSync(value("--view"), `grid ${value("--grid")} ${value("--box")}`)
if (args.includes("--save")) writeFileSync(value("--save"), `clean ${value("--box")}`)
console.log("1371 1600")
