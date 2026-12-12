// Adapted from calendarcn (src/lib/time-zones.ts), MIT License, Copyright (c) 2026 Victor Nogueira.
// https://github.com/vmnog/calendarcn

const DAY_MS = 86_400_000

const formatters = new Map<string, Intl.DateTimeFormat>()

const offsetFormatter = (timeZone: string): Intl.DateTimeFormat => {
  const cached = formatters.get(timeZone)
  if (cached) return cached
  const formatter = new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "longOffset" })
  formatters.set(timeZone, formatter)
  return formatter
}

/** The offset of `timeZone` from UTC at `date`, in minutes: 330 for Kolkata. */
export const offsetMinutes = (date: Date, timeZone: string): number => {
  const name = offsetFormatter(timeZone).formatToParts(date).find((part) => part.type === "timeZoneName")?.value ?? ""
  // "GMT+05:30", "GMT-03:00", or "GMT" for UTC itself
  const match = /GMT([+-])(\d{2}):(\d{2})/.exec(name)
  if (!match) return 0
  const minutes = Number(match[2]) * 60 + Number(match[3])
  return match[1] === "-" ? -minutes : minutes
}

const wallClockOf = (date: Date, timeZone: string): number => date.getTime() + offsetMinutes(date, timeZone) * 60_000

/**
 * `date` as a calendar drawn in `timeZone` shows it: a Date whose local time (`getHours()`, date-fns `format`) reads
 * the clock in `timeZone` at that instant. `date` itself without a zone.
 */
export const toWallClock = (date: Date, timeZone?: string): Date => {
  if (!timeZone) return date
  const wall = new Date(wallClockOf(date, timeZone))
  return new Date(
    wall.getUTCFullYear(),
    wall.getUTCMonth(),
    wall.getUTCDate(),
    wall.getUTCHours(),
    wall.getUTCMinutes(),
    wall.getUTCSeconds(),
    wall.getUTCMilliseconds()
  )
}

/**
 * The instant a clock in `timeZone` reads the local time of `date`: the inverse of `toWallClock`. A time the zone's
 * clocks skip lands after the gap, and one they show twice is the first of the two.
 */
export const fromWallClock = (date: Date, timeZone?: string): Date => {
  if (!timeZone) return date
  const wall = Date.UTC(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
    date.getHours(),
    date.getMinutes(),
    date.getSeconds(),
    date.getMilliseconds()
  )
  // The offsets a day before and a day after: each one that reads back as `wall` gives an instant
  const before = offsetMinutes(new Date(wall - DAY_MS), timeZone)
  const after = offsetMinutes(new Date(wall + DAY_MS), timeZone)
  const instants = [before, after]
    .map((offset) => wall - offset * 60_000)
    .filter((instant) => wallClockOf(new Date(instant), timeZone) === wall)
  if (instants.length > 0) return new Date(Math.min(...instants))
  return new Date(wall - before * 60_000)
}
