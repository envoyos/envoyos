/**
 * One app's storage reservation, background jobs and capability blocks.
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

const bytes = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))

/**
 * Stored bytes, bytes reserved by pending uploads, and the limit. Stored and reserved bytes count toward the limit.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const StorageUsage = Schema.Struct({ stored: bytes, reserved: bytes, limit: bytes })

/**
 * The workloads of one app, keyed by its policy ID.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const Workload = Schema.Struct({
  app: Schema.String,
  capabilities: Schema.Array(Schema.String),
  blocked: Schema.Array(Schema.String),
  storage: StorageUsage,
  runs: Schema.Array(Schema.Struct({
    id: Schema.String,
    name: Schema.String,
    status: Schema.String,
    startedAt: Schema.Int,
    finishedAt: Schema.NullOr(Schema.Int),
    trace: Schema.NullOr(Schema.String)
  })),
  schedules: Schema.Array(Schema.Struct({
    id: Schema.String,
    name: Schema.String,
    revision: Schema.Int,
    paused: Schema.Boolean,
    nextRun: Schema.NullOr(Schema.Int)
  }))
})

/**
 * A decoded workload.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Workload = typeof Workload.Type
