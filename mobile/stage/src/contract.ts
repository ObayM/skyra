import type { SceneIR } from "limn/engine/ir/types"

export type Notation = "ar" | "latin"
export type Language = "en" | "ar"
export type Grade = 1 | 2 | 3 | 4

export type Look = { theme: "dark" | "light"; motion: boolean; language: Language; scale: number }

export type Face = {
  id: string
  front: string
  back: string
  frontScene?: SceneIR
  backScene?: SceneIR
  frontPicture?: string
  backPicture?: string
  notation: Notation
  source: string
}

export type Message = { id: string; role: string; [field: string]: any }
export type Step = { id: string; messages: Message[]; reply?: Message }
export type Press = { does: "check" | "retry" | "next" | "done" | "return"; ready: boolean }

export type ToStage =
  | ({ type: "look" } & Look)
  | { type: "review"; cards: Face[]; at: number; flipped?: boolean; still?: boolean }
  | { type: "go"; cards: Face[]; at: number; flipped?: boolean }
  | { type: "flip" }
  | { type: "grade"; grade: Grade }
  | { type: "lesson"; steps: Step[]; at: number; notation: Notation; title: string }
  | { type: "press" }

export type ToShell =
  | { type: "ready" }
  | { type: "flipped"; id: string }
  | { type: "graded"; id: string; grade: Grade }
  | { type: "step"; at: number }
  | ({ type: "button" } & Press)
  | { type: "moment"; kind: "tick" | "right" | "wrong" | "grab" }
  | { type: "fault"; text: string }
