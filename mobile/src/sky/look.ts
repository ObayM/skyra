import { useLook } from "../theme"
import { skyWordsIn } from "./words"

export const useInk = () => (useLook().theme === "light" ? { star: "#262626", line: "#4a4a4a" } : { star: "#ffffff", line: "#b9c8ff" })
export const useSkyWords = () => skyWordsIn(useLook().language)
