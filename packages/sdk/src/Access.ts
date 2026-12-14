/**
 * Exact app, principal, operation and resource identities. No wildcard expansion.
 * @stability experimental
 * @since 0.0.1
 */
import { Schema } from "effect"

/**
 * Identify one authenticated action on one resource within an installation.
 * @stability experimental
 * @category access
 * @since 0.0.1
 */
export const Operation = Schema.Struct({
  installation: Schema.NonEmptyString,
  app: Schema.NonEmptyString,
  actor: Schema.NonEmptyString,
  capability: Schema.NonEmptyString,
  resource: Schema.NonEmptyString
})

/**
 * Permit exactly one operation until the exclusive Unix millisecond deadline.
 * @stability experimental
 * @category access
 * @since 0.0.1
 */
export const Grant = Schema.Struct({
  ...Operation.fields,
  expiresAt: Schema.Int
})

/**
 * Indicate that no current grant authorizes the requested operation.
 * @stability experimental
 * @category access
 * @since 0.0.1
 */
export class AccessDenied extends Schema.TaggedError<AccessDenied>()("AccessDenied", {}) {}
