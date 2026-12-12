/**
 * When to post: the next good hours for an account, from its audience's activity, the user's quiet hours, and the
 * posting limits (at most three originals a day, ninety minutes between them). The limits are advice: scheduling past
 * them gives warnings, never a refusal.
 *
 * @since 0.0.1
 */
import * as DateTime from "effect/DateTime"
import * as Schema from "effect/Schema"
import type { ActivitySlot } from "../results/BestTimes.ts"
import { isQuiet, type QuietHours } from "../settings/Settings.ts"

/**
 * One posting limit a time breaks: the account's day already full, another post too close, or the user's quiet hours.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const ScheduleWarning = Schema.Struct({
  rule: Schema.Literals(["dayFull", "tooClose", "quietHours"]),
  severity: Schema.Literals(["info", "warning"]),
  message: Schema.String
})

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type ScheduleWarning = typeof ScheduleWarning.Type

/**
 * The posting limits per account: originals a day, and minutes between its own posts. Replies count for neither.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const POSTING_LIMITS = { originalsPerDay: 3, minutesBetween: 90 } as const

const HOUR = 3_600_000
const MINUTE = 60_000

/**
 * The user's settings the timing reads.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Clock {
  readonly timeZone: string
  readonly quietHours: QuietHours | null
}

const partsOf = (at: number, clock: Clock) =>
  DateTime.toParts(DateTime.makeZonedUnsafe(at, { timeZone: clock.timeZone }))

const dayOf = (at: number, clock: Clock) => {
  const parts = partsOf(at, clock)
  return `${parts.year}-${String(parts.month).padStart(2, "0")}-${String(parts.day).padStart(2, "0")}`
}

/**
 * The warnings for posting an original at `at` (epoch milliseconds), given the account's other originals posted or
 * scheduled (`others`): its day already full, another too close, or the user's quiet hours.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const scheduleWarnings = (
  at: number,
  others: ReadonlyArray<number>,
  clock: Clock,
  original: boolean
): ReadonlyArray<ScheduleWarning> => {
  const warnings: Array<ScheduleWarning> = []
  if (isQuiet(clock, DateTime.makeUnsafe(at))) {
    warnings.push({
      rule: "quietHours",
      severity: "info",
      message: "In your quiet hours: the reminder waits until they end."
    })
  }
  if (!original) return warnings
  const day = dayOf(at, clock)
  const sameDay = others.filter((other) => dayOf(other, clock) === day).length
  if (sameDay >= POSTING_LIMITS.originalsPerDay) {
    warnings.push({
      rule: "dayFull",
      severity: "warning",
      message: `The account already has ${sameDay} posts that day: one good post beats three average ones.`
    })
  }
  const nearest = Math.min(...others.map((other) => Math.abs(other - at)))
  if (nearest < POSTING_LIMITS.minutesBetween * MINUTE) {
    warnings.push({
      rule: "tooClose",
      severity: "warning",
      message: `${
        Math.round(nearest / MINUTE)
      } minutes from another post of the account: space them at least 90 minutes apart.`
    })
  }
  return warnings
}

/**
 * The next `count` good hours to post, from `now` (epoch milliseconds) over the next `days`: whole hours outside quiet
 * hours, the most active first (from `heatmap`, in the user's time zone), each keeping the limits for an original with
 * `others` (the account's originals posted or scheduled) and the hours chosen before it. With no activity known, the
 * earliest allowed hours. Returned in time order.
 *
 * **Example** (The busiest hour tomorrow)
 *
 * ```ts import.meta.vitest
 * import { assert } from "@effect/vitest"
 * import { nextSlots } from "@envoyos/tide-domain/plan/Timing"
 *
 * const now = Date.UTC(2026, 11, 7, 20) // a Monday evening, UTC
 * const heatmap = [{ weekday: 2, hour: 9, activity: 40 }]
 * const [slot] = nextSlots({ now, days: 2, count: 1, heatmap, others: [], original: true, clock: { timeZone: "UTC", quietHours: null } })
 * assert.strictEqual(new Date(slot!.at).toISOString(), "2026-12-08T09:00:00.000Z")
 * ```
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const nextSlots = (input: {
  readonly now: number
  readonly days: number
  readonly count: number
  readonly heatmap: ReadonlyArray<ActivitySlot>
  readonly others: ReadonlyArray<number>
  readonly original: boolean
  readonly clock: Clock
}): ReadonlyArray<{ readonly at: number; readonly activity: number }> => {
  const activityOf = new Map(input.heatmap.map((slot) => [`${slot.weekday}:${slot.hour}`, slot.activity]))
  const first = Math.ceil((input.now + 1) / HOUR) * HOUR
  const hours = Array.from({ length: input.days * 24 }, (_, index) => first + index * HOUR).flatMap((at) => {
    if (isQuiet(input.clock, DateTime.makeUnsafe(at))) return []
    const parts = partsOf(at, input.clock)
    return [{ at, activity: activityOf.get(`${parts.weekDay}:${parts.hour}`) ?? 0 }]
  })

  const chosen: Array<{ at: number; activity: number }> = []
  for (const hour of [...hours].sort((a, b) => b.activity - a.activity || a.at - b.at)) {
    if (chosen.length === input.count) break
    const taken = [...input.others, ...chosen.map((slot) => slot.at)]
    const blocked = scheduleWarnings(hour.at, taken, input.clock, input.original).some((warning) =>
      warning.rule === "dayFull" || warning.rule === "tooClose"
    )
    if (!blocked) chosen.push(hour)
  }
  return chosen.sort((a, b) => a.at - b.at)
}
