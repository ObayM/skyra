import { useLook } from "../theme"
import { skyWordsIn } from "./words"

export type Ink = { star: string; line: string; held: string }

export function useInk(): Ink {
  const { theme, colors } = useLook()
  return { ...(theme === "light" ? { star: "#262626", line: "#4a4a4a" } : { star: "#ffffff", line: "#b9c8ff" }), held: colors.gold }
}
export const useSkyWords = () => skyWordsIn(useLook().language)
