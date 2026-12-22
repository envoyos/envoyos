/**
 * The runs the Runs, Queues and run detail screens show.
 * @stability unstable
 * @since 0.0.1
 */
import { JobStatus } from "@envoyos/protocol/Workflows"
import { Schema } from "effect"

// Lists render every field the server sends, so a decoded preview row keeps the fields the screen does not name.
const otherFields = [Schema.Record(Schema.String, Schema.Unknown)] as const

/**
 * One run. The named fields are the ones the screens read. `caller` names the app that called the run's operation, and
 * its slug and name are null once that app is removed.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const Run = Schema.StructWithRest(
  Schema.Struct({
    id: Schema.String,
    app: Schema.String,
    job: Schema.String,
    status: JobStatus,
    journaled: Schema.Boolean,
    generation: Schema.Number,
    progress: Schema.Number,
    created: Schema.Number,
    updated: Schema.Number,
    due: Schema.optional(Schema.Number),
    failure: Schema.optional(Schema.NullOr(Schema.String)),
    parent: Schema.optional(Schema.NullOr(Schema.String)),
    caller: Schema.optional(Schema.Struct({
      installation: Schema.String,
      app: Schema.NullOr(Schema.String),
      name: Schema.NullOr(Schema.String)
    }))
  }),
  otherFields
)

/**
 * A decoded run.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Run = typeof Run.Type

/**
 * One page of runs, newest first. `next` is the cursor of the following page, or `null` on the last page.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface RunsPage {
  readonly items: ReadonlyArray<Run>
  readonly next: string | null
}

/**
 * One step of a run's history: an attempt, a progress update or the trace that started it.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const RunEvent = Schema.StructWithRest(
  Schema.Struct({
    at: Schema.optional(Schema.Number),
    trace: Schema.optional(Schema.NullOr(Schema.String))
  }),
  otherFields
)

/**
 * A decoded run history step.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type RunEvent = typeof RunEvent.Type
