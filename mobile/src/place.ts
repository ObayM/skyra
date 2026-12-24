import Storage from "expo-sqlite/kv-store"

const key = (lesson: string) => `place:${lesson}`

export function lastStep(lesson: string, steps: { id: string }[]) {
  const kept = Storage.getItemSync(key(lesson))
  const at = steps.findIndex(step => step.id === kept)
  return Math.max(0, at < 0 ? Math.min(steps.length - 1, Number(kept) || 0) : at)
}

export const keepStep = (lesson: string, step: string) => Storage.setItemSync(key(lesson), step)

export type ThemeChoice = "system" | "light" | "dark"
export const themeChoice = () => (Storage.getItemSync("theme") as ThemeChoice | null) ?? "system"
export const keepTheme = (choice: ThemeChoice) => Storage.setItemSync("theme", choice)
