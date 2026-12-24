import { LocaleProvider } from "limn/components/i18n/LocaleProvider"
import { MathNotationProvider } from "limn/engine/artex/context"
import { bookNames } from "limn/engine/artex/bookLetters"
import { LookProvider } from "limn/engine/look"
import { createContext, useContext, useMemo, type ReactNode } from "react"
import type { Look, Notation } from "./contract"

const SettingsContext = createContext<Look>({ theme: "dark", motion: true, language: "en", scale: 1 })

export const SettingsProvider = SettingsContext.Provider
export const useSettings = () => useContext(SettingsContext)

export function Notated({ notation, maths, children }: { notation: Notation; maths: string; children: ReactNode }) {
  const { theme, language } = useSettings()
  const names = useMemo(() => (notation === "ar" ? bookNames(maths) : undefined), [notation, maths])
  return (
    <LookProvider theme={theme} names={names}>
      <LocaleProvider lang={language}>
        <MathNotationProvider notation={notation}>{children}</MathNotationProvider>
      </LocaleProvider>
    </LookProvider>
  )
}
