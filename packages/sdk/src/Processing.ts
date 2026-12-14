/**
 * File processing operations on immutable versions.
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

/**
 * Remote processing requires affirmative consent to send the file off host.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Job = Schema.Struct({
  id: Schema.String.check(Schema.isUUID()),
  kind: Schema.Literals(["scan", "metadata", "thumbnail", "pdf", "ocr", "derivative"]),
  consent: Schema.Boolean
})

/**
 * A job result with an output reference, never an external provider key.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Receipt = Schema.Struct({
  id: Schema.String.check(Schema.isUUID()),
  state: Schema.Literals(["completed", "retry", "rejected"]),
  implementation: Schema.String,
  attempts: Schema.Int,
  units: Schema.Int,
  output: Schema.NullOr(Schema.String)
})
