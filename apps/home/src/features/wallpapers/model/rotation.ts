/**
 * Resolve wall clock slots and deterministic playlist positions across reloads.
 * @stability unstable
 * @since 0.0.1
 */
import type { Manifest } from "@envoyos/protocol/Wallpaper"
import { Effect, Schema } from "effect"

// `at` compares as text, so it must be zero-padded `HH:MM`.
const slot = Schema.Struct({
  at: Schema.String.check(Schema.isPattern(/^(?:[01]\d|2[0-3]):[0-5]\d$/)),
  entry: Schema.String
})

const defaulted = <S extends Schema.Top>(schema: S, value: S["Encoded"]) =>
  schema.pipe(Schema.withDecodingDefaultKey(Effect.succeed(value)))

/**
 * The saved rotation. Every field has a default, so a saved value written before a field existed still decodes. Entries
 * name wallpapers by id.
 * @internal
 */
export const decodeRotation = Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Struct({
  playlist: defaulted(Schema.Array(Schema.String), []),
  schedule: defaulted(Schema.Array(slot), []),
  interval: defaulted(Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 1440 })), 30),
  random: defaulted(Schema.Boolean, false),
  start: defaulted(Schema.Number, 0),
  dark: defaulted(Schema.String, "orbit")
})))

/**
 * The wall clock at `now` in `timeZone`. Home passes none, so the device's zone applies, as it does for the desktop
 * clock.
 * @internal
 */
export function wallClock(now: Date, timeZone?: string) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      second: "numeric"
    }).formatToParts(now).map((part) => [part.type, Number(part.value)])
  )
  const year = parts.year!
  const month = parts.month!
  const day = parts.day!
  const hour = parts.hour!
  const minute = parts.minute!

  return {
    year,
    month,
    day,
    clock: String(hour).padStart(2, "0") + ":" + String(minute).padStart(2, "0"),
    /** Days since 1970-01-01 on the wall calendar. */
    days: Math.floor(Date.UTC(year, month - 1, day) / 86400000),
    /** How far the zone's wall clock runs ahead of UTC, in milliseconds. */
    offset: Date.UTC(year, month - 1, day, hour, minute, parts.second!) - Math.floor(now.getTime() / 1000) * 1000
  }
}

// The instant the wall clock in `timeZone` reads the given date and time. Two passes settle a daylight saving change.
function instant(year: number, month: number, day: number, minutes: number, timeZone?: string) {
  const wall = Date.UTC(year, month - 1, day, 0, minutes)
  let at = wall - wallClock(new Date(wall), timeZone).offset

  at = wall - wallClock(new Date(at), timeZone).offset

  return at
}

/** @internal */
export function scheduled(slots: ReadonlyArray<typeof slot.Type>, now: Date, timeZone?: string) {
  const { clock } = wallClock(now, timeZone)
  const sorted = [...slots].sort((a, b) => a.at.localeCompare(b.at))

  return (sorted.findLast((item) => item.at <= clock) ?? sorted.at(-1))?.entry
}

/** @internal */
export function frame(manifest: Manifest, dark: boolean, now: Date, timeZone?: string) {
  if (dark && manifest.dark) return manifest.dark

  return scheduled(manifest.schedule ?? [], now, timeZone) ?? manifest.entry
}

/**
 * The next moment a rotation can show a different entry, in Unix milliseconds, or `Infinity` when none can.
 * `interval` is the playlist length of one entry in minutes from `start`. `times` are `HH:MM` slots on the wall clock
 * of `timeZone`. A daily rotation changes at midnight in that zone.
 * @internal
 */
export function nextRotation(now: Date, rule: {
  readonly interval: number | undefined
  readonly start: number
  readonly times: ReadonlyArray<string>
  readonly daily: boolean
  readonly timeZone?: string | undefined
}) {
  const at = now.getTime()
  const today = wallClock(now, rule.timeZone)
  const boundaries: Array<number> = []

  if (rule.interval) {
    const length = rule.interval * 60000

    boundaries.push(rule.start + (Math.floor((at - rule.start) / length) + 1) * length)
  }

  for (const time of rule.times) {
    const [hours = 0, minutes = 0] = time.split(":").map(Number)
    const next = instant(today.year, today.month, today.day, hours * 60 + minutes, rule.timeZone)

    boundaries.push(
      next > at ? next : instant(today.year, today.month, today.day + 1, hours * 60 + minutes, rule.timeZone)
    )
  }

  if (rule.daily) boundaries.push(instant(today.year, today.month, today.day + 1, 0, rule.timeZone))

  return Math.min(Infinity, ...boundaries)
}

/** @internal */
export function playlistEntry(items: ReadonlyArray<string>, step: number, shuffle: boolean, seed: number) {
  if (!shuffle) return items[step % items.length]

  const order = [...items]
  let state = seed + Math.floor(step / items.length)

  for (let index = order.length - 1; index > 0; index--) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    const other = state % (index + 1)
    ;[order[index], order[other]] = [order[other]!, order[index]!]
  }

  return order[step % items.length]
}
