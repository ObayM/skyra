import type { ToShell } from "./contract"

declare global {
  interface Window {
    ReactNativeWebView?: { postMessage(json: string): void }
    stage: { post(json: string): void }
  }
}

export const tell = (message: ToShell) => window.ReactNativeWebView?.postMessage(JSON.stringify(message))
export const buzz = (kind: "tick" | "right" | "wrong" | "grab") => tell({ type: "moment", kind })
export const fault = (text: string) => tell({ type: "fault", text })
