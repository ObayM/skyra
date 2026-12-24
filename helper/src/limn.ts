export const limn = () => import(process.env.LIMN ?? new URL("../../../limn/dist/index.js", import.meta.url).href)
