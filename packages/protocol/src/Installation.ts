/**
 * Public installation state and the closed set of commands accepted by the host.
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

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
  migrations: Schema.optionalKey(Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)))
})

/**
 * An update requires the exact version reviewed in Console.
 * @stability unstable
 * @category commands
 * @since 0.0.1
 */
export const releaseAction = Schema.Union([
  Schema.Struct({ action: Schema.Literal("check") }),
  Schema.Struct({ action: Schema.Literal("apply"), version })
])

/**
 * A pending request prevents submitting a second change.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const installation = Schema.Struct({ ...releaseStatus.fields, pending: Schema.Boolean })
