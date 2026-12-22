/**
 * Application grants and safe operation receipts. No credential values cross this boundary.
 * @stability unstable
 * @since 0.0.1
 */
import { Context, type Effect, Schema } from "effect"

import { BindingId, ReceiptId } from "./Identifiers.ts"
import { type ServiceError, ServiceReason } from "./Intelligence.ts"

const name = Schema.String.check(Schema.isPattern(/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,159}$/))

/**
 * A signed account request. Optional operations need a separate owner decision.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Requirement = Schema.Struct({
  slot: Schema.String.check(Schema.isPattern(/^[a-z][a-z0-9_-]{0,62}$/)),
  provider: Schema.NonEmptyString,
  kind: Schema.NonEmptyString,
  purpose: Schema.NonEmptyString.check(Schema.isMaxLength(300)),
  required: Schema.Boolean,
  multiple: Schema.Boolean,
  scope: Schema.Literals(["user", "app"]),
  operations: Schema.Array(Schema.NonEmptyString).check(Schema.isMinLength(1), Schema.isMaxLength(250)),
  optionalOperations: Schema.optionalKey(Schema.Array(Schema.NonEmptyString).check(Schema.isMaxLength(250)))
}).check(Schema.makeFilter(({ operations, optionalOperations = [] }) => {
  const names = [...operations, ...optionalOperations]
  return names.length <= 250 && new Set(names).size === names.length
}))

/**
 * Check this request again after the owner returns from Console.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Setup = Schema.Struct({
  slot: Schema.String,
  id: Schema.String,
  url: Schema.String,
  expires: Schema.Int,
  state: Schema.Literals(["pending", "approved", "denied", "expired", "stale"])
})

/**
 * The owner can revoke or replace this binding at any time.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Binding = Schema.Struct({
  id: BindingId,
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
  binding: BindingId,
  revision: Schema.Int.check(Schema.isGreaterThan(0)),
  operation: name,
  input: Schema.Record(Schema.String, Schema.Json).annotate({
    description: "Open by design: operation input, checked against the operation's input schema."
  }),
  key: name,
  cursor: Schema.optionalKey(Schema.NonEmptyString.check(Schema.isMaxLength(2048)))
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
export const Receipt = Schema.Struct({ id: ReceiptId, state: Schema.String, reason: Schema.NullOr(Schema.String) })

/**
 * The receipt, the provider data and the next page cursor, if any.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Response = Schema.Struct({
  receipt: Receipt,
  data: Schema.Json,
  next: Schema.NullOr(Schema.String)
})

/**
 * The reasons a `Connections` call fails with: the integration authority's refusals and a malformed answer.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const ConnectionReason = ServiceReason.pick([
  "Invalid",
  "Missing",
  "Conflict",
  "Denied",
  "Reauthorize",
  "Limited",
  "Unavailable",
  "IdentityChanged",
  "UnsupportedScope",
  "Unknown",
  "Malformed"
])

type ConnectionError = ServiceError<typeof ConnectionReason.Type>

/**
 * Use an approved service account by binding reference.
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class Connections extends Context.Service<Connections, {
  readonly list: Effect.Effect<ReadonlyArray<typeof Binding.Type>, ConnectionError>
  readonly account: (slot: string) => Effect.Effect<ReadonlyArray<typeof Binding.Type>, ConnectionError>
  readonly setup: (slot: string) => Effect.Effect<typeof Setup.Type, ConnectionError>
  readonly status: (id: string) => Effect.Effect<typeof Setup.Type, ConnectionError>
  readonly resume: (binding: BindingId, receipt: ReceiptId) => Effect.Effect<typeof Response.Type, ConnectionError>
  readonly preview: (input: typeof Invocation.Type) => Effect.Effect<typeof Preview.Type, ConnectionError>
  readonly execute: (input: typeof Invocation.Type) => Effect.Effect<typeof Response.Type, ConnectionError>
}>()("@envoyos/sdk/Connections") {}
