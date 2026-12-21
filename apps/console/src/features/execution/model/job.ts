/**
 * The registered jobs the Workflows screens list.
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

/**
 * One registered job. Preview names the app that registered it; the server does not.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const Job = Schema.StructWithRest(
  Schema.Struct({ name: Schema.String, app: Schema.optional(Schema.String) }),
  [Schema.Record(Schema.String, Schema.Unknown)]
)

/**
 * A decoded job.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Job = typeof Job.Type
