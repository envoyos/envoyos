// The IANA time zones a person can pick, named as they'd search for them.

export interface ZoneOption {
  readonly value: string
  /** "Kolkata, Asia": the city first, then where it is. */
  readonly label: string
  /** "GMT+5:30", as of `at`. */
  readonly offset: string
}

// Browsers list some zones by their old names (`Asia/Calcutta`); people search for the city as it is called now.
const RENAMED: Readonly<Record<string, string>> = {
  Calcutta: "Kolkata",
  Kiev: "Kyiv",
  Saigon: "Ho Chi Minh",
  Rangoon: "Yangon",
  Katmandu: "Kathmandu",
  Godthab: "Nuuk"
}

/**
 * A zone's name as people read it, its city as it is called now: "America/Argentina/Buenos_Aires" is "Buenos Aires,
 * America, Argentina", "Asia/Calcutta" is "Kolkata, Asia".
 */
export const zoneLabel = (zone: string): string => {
  const parts = zone.split("/").map((part) => RENAMED[part] ?? part.replaceAll("_", " "))
  const city = parts.at(-1) ?? zone
  return parts.length === 1 ? city : `${city}, ${parts.slice(0, -1).join(", ")}`
}

/** A zone's offset from GMT at `at`: "GMT+5:30", "GMT" (some engines write "GMT+0"). */
export const zoneOffset = (zone: string, at: Date): string => {
  const offset = new Intl.DateTimeFormat("en", { timeZone: zone, timeZoneName: "shortOffset" }).formatToParts(at)
    .find((part) => part.type === "timeZoneName")?.value
  return offset === undefined || offset === "GMT+0" ? "GMT" : offset
}

/** The zone this browser is on. */
export const browserZone = (): string => new Intl.DateTimeFormat().resolvedOptions().timeZone

/** Every zone the browser knows, with UTC, sorted by name; offsets as of `at` (now by default). */
export const zoneOptions = (at: Date = new Date()): ReadonlyArray<ZoneOption> => {
  const zones = new Set(["UTC", ...Intl.supportedValuesOf("timeZone")])
  return [...zones].map((value) => ({ value, label: zoneLabel(value), offset: zoneOffset(value, at) }))
    .sort((a, b) => a.label.localeCompare(b.label))
}
