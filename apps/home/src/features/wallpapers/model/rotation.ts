/**
 * Resolve local clock slots and deterministic playlist positions across reloads.
 * @stability unstable
 * @since 0.0.1
 */
import type { Manifest } from "@envoyos/protocol/Wallpaper"
import { Schema } from "effect"

const slot = Schema.Struct({ at: Schema.String, entry: Schema.String })

/** @internal */
export const decodeRotation = Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Struct({
  playlist: Schema.Array(Schema.String),
  schedule: Schema.Array(slot),
  interval: Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 1440 })),
  random: Schema.Boolean,
  start: Schema.Number,
  dark: Schema.String
})))

/** @internal */
export function scheduled(slots: ReadonlyArray<typeof slot.Type>, now: Date) {
  const clock = String(now.getHours()).padStart(2, "0") + ":" + String(now.getMinutes()).padStart(2, "0")
  const sorted = [...slots].sort((a, b) => a.at.localeCompare(b.at))

  return (sorted.findLast((item) => item.at <= clock) ?? sorted.at(-1))?.entry
}

/** @internal */
export function frame(manifest: Manifest, dark: boolean, now: Date) {
  if (dark && manifest.dark) return manifest.dark

  return scheduled(manifest.schedule ?? [], now) ?? manifest.entry
}

/**
 * The next moment a rotation can show a different entry, in Unix milliseconds, or `Infinity` when none can.
 * `interval` is the playlist length of one entry in minutes from `start`. `times` are local `HH:MM` slots. A daily
 * rotation changes at local midnight.
 * @internal
 */
export function nextRotation(now: Date, rule: {
  readonly interval: number | undefined
  readonly start: number
  readonly times: ReadonlyArray<string>
  readonly daily: boolean
}) {
  const at = now.getTime()
  const boundaries: Array<number> = []

  if (rule.interval) {
    const length = rule.interval * 60000

    boundaries.push(rule.start + (Math.floor((at - rule.start) / length) + 1) * length)
  }

  for (const time of rule.times) {
    const [hours = 0, minutes = 0] = time.split(":").map(Number)
    const next = new Date(now)

    next.setHours(hours, minutes, 0, 0)
    if (next.getTime() <= at) next.setDate(next.getDate() + 1)
    boundaries.push(next.getTime())
  }

  if (rule.daily) boundaries.push(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime())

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
