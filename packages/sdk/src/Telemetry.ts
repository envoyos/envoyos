/**
 * Application measurements exclude free text, credentials and caller-supplied identity.
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

/**
 * Stable operation names keep metric series bounded across releases.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Operation = Schema.Literals([
  "document.read",
  "document.write",
  "document.index",
  "document.import",
  "document.export",
  "search.query",
  "storage.read",
  "storage.write",
  "model.generate",
  "workflow.execute",
  "event.receive",
  "tool.invoke",
  "notification.send"
])

/**
 * Completed operation timing in elapsed milliseconds. The issuer supplies the application and timestamp.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Measurement = Schema.Struct({
  durationMs: Schema.Finite.check(Schema.isBetween({ minimum: 0, maximum: 86400000 })),
  outcome: Schema.Literals(["Success", "Failed", "Cancelled"])
})

/**
 * One completed operation and its timing, as an installed app reports it in a batch. The issuer supplies the
 * application and timestamp.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Measured = Schema.Struct({ operation: Operation, ...Measurement.fields })
