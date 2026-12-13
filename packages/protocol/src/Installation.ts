/**
 * Public installation state and the closed set of commands accepted by the host.
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

const app = Schema.String.check(Schema.isPattern(/^[a-z][a-z0-9-]{0,62}$/))
const version = Schema.NonEmptyString.check(Schema.isMaxLength(128))

/**
 * The host publishes a snapshot without credentials or filesystem paths.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const releaseStatus = Schema.Struct({
  version,
  available: Schema.NullOr(version),
  channel: Schema.Literals(["stable", "beta", "rc"]),
  mode: Schema.Literals(["notify", "auto"]),
  checkedAt: Schema.NullOr(Schema.Int),
  result: Schema.NullOr(Schema.String),
  notes: Schema.optionalKey(Schema.String),
  migrations: Schema.optionalKey(Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))),
  apps: Schema.Array(Schema.Struct({
    id: app,
    name: Schema.NonEmptyString,
    enabled: Schema.Boolean,
    description: Schema.optionalKey(Schema.String)
  }))
})

/**
 * An update requires the exact version reviewed in Console.
 * @stability unstable
 * @category commands
 * @since 0.0.1
 */
export const releaseAction = Schema.Union([
  Schema.Struct({ action: Schema.Literal("check") }),
  Schema.Struct({ action: Schema.Literal("apply"), version }),
  Schema.Struct({ action: Schema.Literals(["enable", "disable"]), app })
])

/**
 * A pending request prevents submitting a second change.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const installation = Schema.Struct({ ...releaseStatus.fields, pending: Schema.Boolean })
