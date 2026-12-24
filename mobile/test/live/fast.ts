const real = globalThis.setTimeout
const times = Number(process.argv[2] ?? 20)
globalThis.setTimeout = ((run: () => void, ms = 0) => real(run, ms / times)) as typeof setTimeout
