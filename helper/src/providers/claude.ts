type Newer = { model: string; name: string }

const listedSince = "2.1.354"

const newer: Record<string, Newer> = {
  opus: { model: "claude-opus-5-6", name: "Opus 5.6" },
  sonnet: { model: "claude-sonnet-5-6", name: "Sonnet 5.6" },
}

export function newerThan(version: string | null | undefined, alias: string): Newer | null {
  if (!version || Bun.semver.order(version, listedSince) >= 0) return null
  return newer[alias] ?? null
}
