export type Block = { type: "text"; text: string } | { type: "image"; data: string; mimeType: string }

export type Turn = { wrote: boolean; posed: boolean; stopping: boolean; card?: object | null }

export type SessionOptions = {
  chat: unknown
  command: string[]
  home: string
  instructions: string
  mcp: { url: string; token: string; tools: string[] }
  shows?: string[]
  model?: string
  effort?: string
  resume?: string
  turn: Turn
  emit: (msg: object) => void
  log?: (...parts: unknown[]) => void
}

export type Model = { id: string; name: string; efforts: string[]; defaultEffort: string | null }

export type Status = { signedIn: boolean; models: Model[] }

export const lockRefusal = "Skyra only lets you use Skyra's own tools."
