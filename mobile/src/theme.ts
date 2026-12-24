import { createContext, useContext } from "react"

const dark = {
  night: "#121212",
  bar: "#0d0d0d",
  surface: "#1b1b1b",
  raised: "#242424",
  pressed: "#343434",
  text: "#ececec",
  second: "#a8a8a8",
  faint: "#787878",
  line: "rgba(255,255,255,0.08)",
  blue: "#346bf1",
  bluePressed: "#2f60d9",
  blueText: "#5a91ff",
  gold: "#ffd479",
  red: "#ff8f8f",
}

const light: typeof dark = {
  night: "#ffffff",
  bar: "#f7f7f7",
  surface: "#ffffff",
  raised: "#f0f0f0",
  pressed: "#e0e0e0",
  text: "#1a1a1a",
  second: "#5e5e5e",
  faint: "#8f8f8f",
  line: "rgba(0,0,0,0.08)",
  blue: "#346bf1",
  bluePressed: "#2f60d9",
  blueText: "#3d73f2",
  gold: "#c98a0b",
  red: "#d23f3f",
}

export type Look = { theme: "dark" | "light"; language: "en" | "ar"; colors: typeof dark }

export const lookOf = (theme: Look["theme"], language: Look["language"]): Look => ({ theme, language, colors: theme === "light" ? light : dark })

export const LookContext = createContext<Look>(lookOf("dark", "en"))
export const useLook = () => useContext(LookContext)
