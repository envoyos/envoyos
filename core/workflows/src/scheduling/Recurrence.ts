/**
 * Civil time rules and bounded downtime recovery.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { ScheduleRule } from "@envoyos/protocol/Workflows"
import { Cron, DateTime, Effect, Option, Result, Schema } from "effect"

/**
 * A zoned calendar rule, millisecond interval or one-time UTC timestamp.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Rule = typeof ScheduleRule.Type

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

// Returns the next instant after `after`, or `null` once a one-time rule has fired.
type Next = (after: number) => Effect.Effect<number | null, ScheduleError>

// Cron.next can shift nonexistent local times into the next hour. Enumerate wall
// times first, then keep only instants that round-trip through the requested zone.
const calendar = Effect.fnUntraced(function*(expression: string, timezone: string, reverse = false) {
  if (expression.trim().split(/\s+/).length !== 5 || expression.length > 128) return yield* invalid()

  const cron = Cron.parse(expression, "UTC")
  const timeZone = DateTime.zoneMakeNamed(timezone)

  if (Result.isFailure(cron) || Option.isNone(timeZone)) return yield* invalid()

  return Effect.fnUntraced(function*(after: number) {
    const start = DateTime.makeZoned(after, { timeZone: timeZone.value })

    if (Option.isNone(start)) return yield* invalid()

    let cursor = DateTime.toDate(start.value)
    // Cron.prev is strictly before its input, even at an exact minute boundary.
    if (reverse) cursor.setUTCMinutes(cursor.getUTCMinutes() + 1, 0, 0)
    for (let step = 0; step <= 1440; step++) {
      const from = cursor
      // Cron.next and Cron.prev throw when no date matches, such as for 30 February.
      cursor = yield* Effect.try({
        try: () => reverse ? Cron.prev(cron.success, from) : Cron.next(cron.success, from),
        catch: invalid
      })
      const instant = DateTime.makeZoned(cursor, {
        timeZone: timeZone.value,
        adjustForTimeZone: true,
        disambiguation: "earlier"
      })

      if (Option.isNone(instant)) return yield* invalid()

      const at = DateTime.toEpochMillis(instant.value)
      if ((reverse ? at <= after : at > after) && DateTime.toDate(instant.value).getTime() === cursor.getTime()) {
        return at
      }
    }
    return yield* invalid()
  })
})

const advance = Effect.fnUntraced(function*(rule: Rule, start: number) {
  switch (rule.kind) {
    case "once": {
      if (!Number.isSafeInteger(rule.at) || rule.at > 8640000000000000) return yield* invalid()

      const next: Next = (after) => Effect.succeed(rule.at > after ? rule.at : null)
      return next
    }
    case "interval": {
      const step = rule.everyMs
      if (!Number.isSafeInteger(step) || step < 1000 || step > 31536000000) return yield* invalid()

      const next: Next = (after) => Effect.succeed(start + (Math.floor((after - start) / step) + 1) * step)
      return next
    }
    case "cron": {
      const next: Next = yield* calendar(rule.expression, rule.timezone)
      return next
    }
  }
})

/**
 * Returns up to five future UTC instants in milliseconds using the scheduler's time-zone policy.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const preview = Effect.fnUntraced(function*(rule: Rule, now: number) {
  const next = yield* advance(rule, now)
  const times: Array<number> = []
  let at = yield* next(now)
  while (at !== null && times.length < 5) {
    times.push(at)
    at = yield* next(at)
  }
  if (!times.length) return yield* invalid()
  return times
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
export const due = Effect.fnUntraced(function*(schedule: Pending, first: number, now: number) {
  if (now < first) return { times: [], nextAt: first }
  const { rule, misfire } = schedule
  const next = yield* advance(rule, first)
  const times: Array<number> = []
  if (misfire === "catch_up_once") {
    const last = rule.kind === "interval" ?
      first + Math.floor((now - first) / rule.everyMs) * rule.everyMs
      : rule.kind === "cron"
      ? yield* (yield* calendar(rule.expression, rule.timezone, true))(now)
      : first
    let latest = Math.max(first, last)
    // During the second pass through a repeated hour a later wall minute may
    // already have occurred on the first pass. Only that repeated span needs scanning.
    if (rule.kind === "cron") {
      let following = yield* next(latest)
      while (following !== null && following <= now) {
        latest = following
        following = yield* next(latest)
      }
    }
    times.push(latest)
  } else if (misfire === "skip") {
    const following = yield* next(first)
    if (now - first < 60000 && (following === null || following > now)) times.push(first)
  } else {
    let at: number | null = first
    while (at !== null && at <= now && times.length < schedule.catchUpLimit) {
      times.push(at)
      at = yield* next(at)
    }
  }
  return { times, nextAt: yield* next(now) }
})
