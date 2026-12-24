import Storage from "expo-sqlite/kv-store"

const key = (lesson: string) => `place:${lesson}`

export const lastStep = (lesson: string) => Number(Storage.getItemSync(key(lesson))) || 0
export const keepStep = (lesson: string, at: number) => Storage.setItemSync(key(lesson), String(at))

export type ThemeChoice = "system" | "light" | "dark"
export const themeChoice = () => (Storage.getItemSync("theme") as ThemeChoice | null) ?? "system"
export const keepTheme = (choice: ThemeChoice) => Storage.setItemSync("theme", choice)
