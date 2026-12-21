/**
 * The requests the Approvals screen lists.
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

/**
 * One approval request. `status` is the decision, or `Pending` before one. `digest` names the exact request the owner
 * reviewed, so a decision never applies to a changed request.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const Approval = Schema.StructWithRest(
  Schema.Struct({
    id: Schema.String,
    app: Schema.String,
    job: Schema.String,
    status: Schema.String,
    expires: Schema.Number,
    run: Schema.optional(Schema.String),
    digest: Schema.optional(Schema.String)
  }),
  [Schema.Record(Schema.String, Schema.Unknown)]
)

/**
 * A decoded approval request.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Approval = typeof Approval.Type
