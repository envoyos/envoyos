/**
 * Owner-readable backup evidence. The offline archive and decryption material stay private.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Uuid } from "@envoyos/sdk/Identifiers"
import { Schema } from "effect"

/**
 * A backup attempt can fail without invalidating earlier successful checkpoints.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const point = Schema.Struct({
  id: Uuid,
  started: Schema.Int,
  state: Schema.Literals(["Pending", "Verified", "Unusable"]),
  target: Schema.NullOr(Schema.Int),
  verified: Schema.NullOr(Schema.Int),
  backup: Schema.NullOr(Schema.String),
  count: Schema.NullOr(Schema.Int),
  bytes: Schema.NullOr(Schema.Int),
  digest: Schema.NullOr(Schema.String)
})

/**
 * Stable measurements shared by the owner dashboard and the operator.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const recoverySummary = Schema.Record(Schema.String, Schema.Number)
