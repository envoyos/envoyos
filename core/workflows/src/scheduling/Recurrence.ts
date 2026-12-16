/**
 * Civil time rules and bounded downtime recovery.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { scheduleRule } from "@envoyos/protocol/Workflows"
import { Cron, DateTime, Effect, Schema } from "effect"

/**
 * A zoned calendar rule, millisecond interval or one-time UTC timestamp.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Rule = typeof scheduleRule.Type

/**
 * Invalid recurrence, stale revision or missing schedule.
 *
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class ScheduleError extends Schema.TaggedError<ScheduleError>()("ScheduleError", {
  reason: Schema.Literals(["Invalid", "Conflict", "Missing"])
}) {}

const invalid = () => new ScheduleError({ reason: "Invalid" })

// Cron.next can shift nonexistent local times into the next hour. Enumerate wall
// times first, then keep only instants that round-trip through the requested zone.
function calendar(expression: string, timezone: string, reverse = false) {
  if (expression.trim().split(/\s+/).length !== 5 || expression.length > 128) throw invalid()
  const cron = Cron.parseUnsafe(expression, "UTC")
  const timeZone = DateTime.zoneMakeNamedUnsafe(timezone)

  return (after: number) => {
    let cursor = DateTime.toDate(DateTime.makeZonedUnsafe(after, { timeZone }))
    // Cron.prev is strictly before its input, even at an exact minute boundary.
    if (reverse) cursor.setUTCMinutes(cursor.getUTCMinutes() + 1, 0, 0)
    for (let i = 0; i <= 1440; i++) {
      cursor = reverse ? Cron.prev(cron, cursor) : Cron.next(cron, cursor)
      const instant = DateTime.makeZonedUnsafe(cursor, { timeZone, adjustForTimeZone: true, disambiguation: "earlier" })
      const at = DateTime.toEpochMillis(instant)
      if ((reverse ? at <= after : at > after) && DateTime.toDate(instant).getTime() === cursor.getTime()) return at
    }
    throw invalid()
  }
}

function advance(rule: Rule, start: number): (after: number) => number | null {
  switch (rule.kind) {
    case "once":
      if (!Number.isSafeInteger(rule.at) || rule.at > 8640000000000000) throw invalid()
      return (after) => rule.at > after ? rule.at : null
    case "interval": {
      const step = rule.everyMs
      if (!Number.isSafeInteger(step) || step < 1000 || step > 31536000000) throw invalid()
      return (after) => start + (Math.floor((after - start) / step) + 1) * step
    }
    case "cron":
      return calendar(rule.expression, rule.timezone)
  }
}

/**
 * Returns up to five future UTC instants in milliseconds using the scheduler's time-zone policy.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const preview = (rule: Rule, now: number) => Effect.try({
  try: () => {
    const next = advance(rule, now)
    const times: Array<number> = []
    let at = next(now)
    while (at !== null && times.length < 5) {
      times.push(at)
      at = next(at)
    }
    if (!times.length) throw invalid()
    return times
  },
  catch: invalid
})

interface Pending {
  readonly rule: Rule
  readonly misfire: "skip" | "catch_up_once" | "catch_up_all"
  readonly catchUpLimit: number
}

/**
 * Selects missed executions and the next cursor according to the configured catch-up limit.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const due = (schedule: Pending, first: number, now: number) => Effect.try({
  try: () => {
    if (now < first) return { times: [], nextAt: first }
    const { rule, misfire } = schedule
    const next = advance(rule, first)
    const times: Array<number> = []
    if (misfire === "catch_up_once") {
      const last = rule.kind === "interval" ?
        first + Math.floor((now - first) / rule.everyMs) * rule.everyMs
        : rule.kind === "cron"
        ? calendar(rule.expression, rule.timezone, true)(now)
        : first
      let latest = Math.max(first, last)
      // During the second pass through a repeated hour a later wall minute may
      // already have occurred on the first pass. Only that repeated span needs scanning.
      if (rule.kind === "cron") {
        let following = next(latest)
        while (following !== null && following <= now) {
          latest = following
          following = next(latest)
        }
      }
      times.push(latest)
    } else if (misfire === "skip") {
      const following = next(first)
      if (now - first < 60000 && (following === null || following > now)) times.push(first)
    } else {
      let at: number | null = first
      while (at !== null && at <= now && times.length < schedule.catchUpLimit) {
        times.push(at)
        at = next(at)
      }
    }
    return { times, nextAt: next(now) }
  },
  catch: invalid
})
