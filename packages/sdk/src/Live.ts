/**
 * Server-sent invalidations. Fetch the current value through the authorized resource API.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

/**
 * Every resource kind a platform live hint can name. `core/events` declares which events publish each one, and the
 * Console maps each kind to the queries it changes, so adding a kind is a type error until both know it. Installed
 * apps publish their own kinds through the app runtime, so `LiveHint.resource` stays an open string.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const LiveResource = Schema.Literals([
  "agent",
  "application",
  "approval",
  "binding",
  "connection",
  "demo",
  "device",
  "file",
  "grant",
  "integration",
  "invitation",
  "item",
  "machine",
  "notification",
  "public-file",
  "report",
  "run",
  "settings",
  "share",
  "sync",
  "upload",
  "webhook",
  "widget"
])

/**
 * A resource kind a live hint can name.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type LiveResource = typeof LiveResource.Type

/**
 * Identifies the changed resource without exposing its contents. Platform hints name a `LiveResource`.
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
