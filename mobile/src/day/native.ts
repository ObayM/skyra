import { requireNativeModule } from "expo"

type Day = {
  save(days: string | null): void
  reminder(): number | null
  remindAt(minutes: number | null): void
  canNotify(): boolean
  took(url: string): boolean
  pickTime(minutes: number): Promise<number | null>
}

export const native = requireNativeModule<Day>("SkyraDay")
