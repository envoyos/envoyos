/**
 * Application grants and safe operation receipts. No credential values cross this boundary.
 * @stability unstable
 * @since 0.0.1
 */
import { Context, type Effect, Schema } from "effect"
import type { ServiceError } from "./Intelligence.ts"

/**
 * The owner can revoke or replace this binding at any time.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Binding = Schema.Struct({
  id: Schema.String,
  slot: Schema.String,
  revision: Schema.Int,
  provider: Schema.String,
  target: Schema.String,
  operations: Schema.Array(Schema.String)
})

/**
 * Retry the same logical operation with its original key and binding revision.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Invocation = Schema.Struct({
  binding: Schema.String,
  revision: Schema.Int,
  operation: Schema.String,
  key: Schema.String,
  input: Schema.JsonObject,
  cursor: Schema.optionalKey(Schema.String)
})

/**
 * Validated destination and field names. Preview sends no request and consumes no call.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Preview = Schema.Struct({
  provider: Schema.String,
  target: Schema.String,
  operation: Schema.String,
  inputFields: Schema.Array(Schema.String),
  approval: Schema.Boolean,
  dailyRemaining: Schema.NullOr(Schema.Int)
})

/**
 * Pending and unknown receipts do not imply successful delivery.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Response = Schema.Struct({
  receipt: Schema.Struct({ id: Schema.String, state: Schema.String, reason: Schema.NullOr(Schema.String) }),
  data: Schema.Json,
  next: Schema.NullOr(Schema.String)
})

/**
 * Use an approved service account by binding reference.
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class Connections extends Context.Service<Connections, {
  readonly list: Effect.Effect<ReadonlyArray<typeof Binding.Type>, ServiceError>
  readonly preview: (input: typeof Invocation.Type) => Effect.Effect<typeof Preview.Type, ServiceError>
  readonly execute: (input: typeof Invocation.Type) => Effect.Effect<typeof Response.Type, ServiceError>
}>()("@envoyos/sdk/Connections") {}
