/**
 * Request authority and typed integration failures.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { Transaction } from "@envoyos/database/Database"
import type { Call } from "@envoyos/identity/Contract"
import { environment } from "@envoyos/protocol/Integrations"
import { FreshSignInRequired } from "@envoyos/sdk/Errors"
import type { OwnerId } from "@envoyos/sdk/Identifiers"
import { Clock, Config, Effect, Schema } from "effect"

/**
 * Only the authenticated owner and trusted scheduled jobs may use these credentials.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Principal = {
  readonly owner: OwnerId
  readonly apps: ReadonlyArray<string>
  readonly fresh: boolean
  readonly trace: string
}

/**
 * Stable codes exclude remote error bodies and credentials. `retryAfter` is in seconds and only accompanies `Limited`.
 *
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class IntegrationError extends Schema.TaggedError<IntegrationError>()("IntegrationError", {
  reason: Schema.Literals([
    "Invalid",
    "Missing",
    "Conflict",
    "Denied",
    "Reauthorize",
    "Limited",
    "Unavailable",
    "IdentityChanged",
    "UnsupportedScope",
    "Unknown"
  ]),
  retryAfter: Schema.optionalKey(Schema.Int)
}) {}

/**
 * Creates a typed rejection at the point where a guard fails.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const reject = (reason: IntegrationError["reason"]) => new IntegrationError({ reason })

/**
 * Requires a recent owner verification before changing account authority. A stale one fails
 * `FreshSignInRequired`, which keeps the owner signed in.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const fresh = (principal: Principal) => principal.fresh ? Effect.void : Effect.fail(new FreshSignInRequired())

/**
 * Builds the vault and audit context inside the active transaction.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const context = Effect.fnUntraced(function*(tx: Transaction, principal: Principal) {
  return {
    tx,
    apps: principal.apps,
    actor: { id: principal.owner, kind: "owner", fresh: principal.fresh },
    traceId: principal.trace,
    origin: "integrations",
    now: yield* Clock.currentTimeMillis
  } satisfies Call
})

/**
 * The server chooses the environment. Requests cannot override it.
 *
 * @stability unstable
 * @category configuration
 * @since 0.0.1
 */
export const deployment = Config.schema(environment, "ENVIRONMENT").pipe(Config.withDefault("production"))
