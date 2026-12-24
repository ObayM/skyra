const names: Record<string, string> = { ar: "Arabic", en: "English" }

export const languageNames = { of: (code: string) => names[code] ?? code }
