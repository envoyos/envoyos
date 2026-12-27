/**
 * Request authority and typed integration failures.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { Transaction } from "@envoyos/database/Database"
import { provideRequest } from "@envoyos/identity/Contract"
import type { OwnerId } from "@envoyos/sdk/Identifiers"
import { Schema } from "effect"

/**
 * Only the authenticated owner and trusted scheduled jobs may use these credentials. `attended` marks a request the
 * owner made in person. An agent, an MCP client, an automation or a scheduled job leaves it out.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Principal = {
  readonly owner: OwnerId
  readonly apps: ReadonlyArray<string>
  readonly fresh: boolean
  readonly attended?: true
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
 * Provides the principal as the current owner, with the transaction and a request context timed at `now`, to the vault
 * and audit operations of one integration transaction.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const authority = (tx: Transaction, principal: Principal, now: number) =>
  provideRequest(
    tx,
    { id: principal.owner, kind: "owner", fresh: principal.fresh },
    { apps: principal.apps, traceId: principal.trace, origin: "integrations", now }
  )

/**
 * The server chooses the environment. Requests cannot override it.
 *
 * @stability unstable
 * @category re-exports
 * @since 0.0.1
 */
export { deployment } from "./IntegrationsConfig.ts"
