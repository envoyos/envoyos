/**
 * Server-sent invalidations. Fetch the current value through the authorized resource API.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

/**
 * Identifies the changed resource without exposing its contents.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const LiveHint = Schema.Struct({
  app: Schema.NonEmptyString,
  resource: Schema.NonEmptyString,
  id: Schema.NonEmptyString,
  revision: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
  name: Schema.NonEmptyString
})

/**
 * Refresh active views when individual hints may be missing. Stop on revocation.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const LiveMessage = Schema.Union([
  LiveHint,
  Schema.Struct({ refresh: Schema.Literal(true) }),
  Schema.Struct({ revoked: Schema.Literal(true) })
])
