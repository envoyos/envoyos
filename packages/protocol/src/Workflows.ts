/**
 * Browser-safe execution contracts shared by Drizzle, Scalar and Console.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { JobStatus } from "@envoyos/sdk/Jobs"
import { DateTime, Option, Schema } from "effect"

/**
 * States visible while a durable run waits, executes or reaches a final outcome.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const runStatus = JobStatus

/**
 * Calendar, interval and one-time schedule definitions. Numeric times use milliseconds.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export { ScheduleRule as scheduleRule } from "@envoyos/sdk/Jobs"

/**
 * Per-installation job policy. The window uses wall-clock minutes in `timezone`, an IANA zone. The start is inclusive
 * and the end is exclusive.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const workerPolicy = {
  state: Schema.Literals(["active", "paused", "draining", "stopped"]),
  revision: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
  concurrency: Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 32 })),
  capacity: Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 10000 })),
  startMinute: Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 1439 })),
  endMinute: Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 1440 })),
  timezone: Schema.NonEmptyString.check(
    Schema.isMaxLength(100),
    Schema.makeFilter((zone) => Option.isSome(DateTime.zoneMakeNamed(zone)))
  )
}

/**
 * Owner-visible worker counters. No arguments, principals or job results.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const workerStatus = Schema.Struct({
  active: Schema.Int,
  queued: Schema.Int,
  oldestSeconds: Schema.Int,
  reason: Schema.Literals([
    "idle",
    "running",
    "permission",
    "approval",
    "retry",
    "window",
    "capacity",
    "queued",
    "unhealthy",
    "paused",
    "draining",
    "stopped"
  ])
})

/**
 * Recovery only applies to the generation the owner reviewed.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const journalResolution = Schema.Struct({
  generation: Schema.Int.check(Schema.isGreaterThan(0)),
  decision: Schema.Literals(["retry", "cancel", "confirm"])
})

/**
 * Owner-visible checkpoints. Step inputs, results, digests and provider keys stay private.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const runJournal = Schema.Struct({
  generation: journalResolution.fields.generation,
  status: runStatus,
  journaled: Schema.Boolean,
  nextRetry: Schema.NullOr(Schema.Int),
  canResume: Schema.Boolean,
  canCancel: Schema.Boolean,
  steps: Schema.Array(Schema.Struct({
    name: Schema.String,
    state: Schema.Literals(["started", "completed", "delayed", "retryable", "uncertain", "cancelled", "refused"]),
    mode: Schema.Literals(["safe", "external", "deduplicated", "delay"]),
    attempts: Schema.Int,
    updated: Schema.Int,
    due: Schema.NullOr(Schema.Int)
  }))
})
