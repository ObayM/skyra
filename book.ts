import { makePdf } from "../skyra/helper/test/pdf.ts"

await Bun.write(Bun.argv[2], makePdf(["ONE", "TWO"]))
