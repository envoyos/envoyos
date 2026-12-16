/**
 * Browser-safe execution contracts shared by Drizzle, Scalar and the job registry.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

/**
 * States visible while a durable run waits, executes or reaches a final outcome.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const runStatus = Schema.Literals([
  "queued",
  "dispatching",
  "waiting_capacity",
  "waiting_signal",
  "waiting_approval",
  "running",
  "retrying",
  "reconciling",
  "cancelling",
  "cancelled",
  "completed",
  "failed",
  "timed_out"
])

/**
 * Calendar, interval and one-time schedule definitions. Numeric times use milliseconds.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export { ScheduleRule as scheduleRule } from "@envoyos/sdk/Jobs"

const uuid = Schema.String.check(Schema.isUUID())

/**
 * Search model selection with the active model as fallback.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const repairInput = Schema.Struct({ model: Schema.optionalKey(Schema.Literals(["fixture-v1", "fixture-v2"])) })

/**
 * Report target and optional integration credential reference.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const reportInput = Schema.Struct({ resourceId: uuid, bindingId: Schema.optionalKey(uuid) })

/**
 * Reference to a stored image owned by the submitting application.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const imageInput = Schema.Struct({ objectId: uuid })

/**
 * Bounded demo text and an optional wait for an owner signal.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const echoInput = Schema.Struct({
  message: Schema.String.check(Schema.isPattern(/^[A-Za-z ]{1,40}$/)),
  wait: Schema.optionalKey(Schema.Boolean)
})

/**
 * Per-installation job policy. UTC start is inclusive and end is exclusive.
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
  endMinute: Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 1440 }))
}

/**
 * Owner-visible worker counters. No arguments, principals or job results.
 * @stability unstable
 * @category schemas
 * @since 0.1.0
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
