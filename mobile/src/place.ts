import Storage from "expo-sqlite/kv-store"

const key = (lesson: string) => `place:${lesson}`

export const lastStep = (lesson: string) => Number(Storage.getItemSync(key(lesson))) || 0
export const keepStep = (lesson: string, at: number) => Storage.setItemSync(key(lesson), String(at))
