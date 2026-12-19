/**
 * Exact app, principal, operation and resource identities. No wildcard expansion.
 * @stability unstable
 * @since 0.0.1
 */
import { Context, type Effect, Schema } from "effect"

import { capability } from "./Capability.ts"
import { Key } from "./Identifiers.ts"

/**
 * Identify one authenticated action on one resource within an installation.
 * @stability unstable
 * @category access
 * @since 0.0.1
 */
export const Operation = Schema.Struct({
  installation: Key,
  app: Key,
  actor: Key,
  capability,
  resource: Schema.NonEmptyString
})

/**
 * Permit exactly one operation until the exclusive Unix millisecond deadline.
 * @stability unstable
 * @category access
 * @since 0.0.1
 */
export const Grant = Schema.Struct({
  ...Operation.fields,
  expiresAt: Schema.Int
})

/**
 * Indicate that no current grant authorizes the requested operation.
 * @stability unstable
 * @category access
 * @since 0.0.1
 */
export class AccessDenied extends Schema.TaggedError<AccessDenied>()("AccessDenied", {}) {}

/**
 * A trusted resolver supplies the authenticated identity and its current grants on every use.
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class Authority extends Context.Service<Authority, {
  readonly current: Effect.Effect<{
    readonly installation: string
    readonly app: string
    readonly actor: string
    readonly grants: ReadonlyArray<typeof Grant.Type>
  }, AccessDenied>
}>()("@envoyos/sdk/Authority") {}
