import { registerRootComponent } from "expo"
import { App } from "./src/App"

type Tracker = { allRejections: boolean; onUnhandled: (id: number, error: unknown) => void }
type Hermes = { enablePromiseRejectionTracker?: (tracker: Tracker) => void }

const hermes = (globalThis as unknown as { HermesInternal?: Hermes }).HermesInternal
hermes?.enablePromiseRejectionTracker?.({ allRejections: true, onUnhandled: (_, error) => console.error("unhandled", (error as Error)?.message, (error as Error)?.stack) })

registerRootComponent(App)
