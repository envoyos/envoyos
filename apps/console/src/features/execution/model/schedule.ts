/**
 * The schedules the Schedules screens show.
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

const otherFields = [Schema.Record(Schema.String, Schema.Unknown)] as const

/**
 * One schedule. The named fields are the ones the screens read.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const Schedule = Schema.StructWithRest(
  Schema.Struct({
    id: Schema.String,
    app: Schema.String,
    job: Schema.String,
    revision: Schema.Number,
    paused: Schema.Boolean,
    deleted: Schema.optional(Schema.Boolean),
    retrySafe: Schema.optional(Schema.Boolean),
    nextAt: Schema.NullOr(Schema.Number),
    misfire: Schema.optional(Schema.String),
    catchUpLimit: Schema.optional(Schema.Number),
    expiresAfterMs: Schema.optional(Schema.NullOr(Schema.Number)),
    lastSkippedAt: Schema.optional(Schema.NullOr(Schema.Number)),
    skipReason: Schema.optional(Schema.NullOr(Schema.String))
  }),
  otherFields
)

/**
 * A decoded schedule.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Schedule = typeof Schedule.Type

/**
 * One run a schedule submitted.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const Occurrence = Schema.StructWithRest(
  Schema.Struct({ run: Schema.String, submittedAt: Schema.Number }),
  otherFields
)

/**
 * A decoded schedule occurrence.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Occurrence = typeof Occurrence.Type
