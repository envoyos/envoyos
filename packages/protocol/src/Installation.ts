/**
 * Public installation state and the closed set of commands accepted by the host.
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

import { Candidate, UpdatePolicy } from "./Updates.ts"

const version = Schema.NonEmptyString.check(Schema.isMaxLength(128))

const approval = Candidate.fields.digest

const window = { version, zone: UpdatePolicy.fields.zone, hour: UpdatePolicy.fields.hour }

/**
 * The update window and pause state the host applies to one installation.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const releaseSchedule = Schema.Struct({ ...window, paused: Schema.Boolean })

/**
 * The host publishes a snapshot without credentials or filesystem paths.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const releaseStatus = Schema.Struct({
  version,
  available: Schema.NullOr(version),
  approval: Schema.optionalKey(approval),
  rollback: Schema.optionalKey(Schema.Struct({ version, approval, compatible: Schema.Boolean })),
  progress: Schema.optionalKey(Schema.String),
  scheduled: Schema.optionalKey(Schema.NullOr(releaseSchedule)),
  channel: Schema.Literals(["stable", "beta", "rc"]),
  mode: Schema.Literals(["notify", "auto"]),
  checkedAt: Schema.NullOr(Schema.Int),
  result: Schema.NullOr(Schema.String),
  notes: Schema.optionalKey(Schema.String),
  migrations: Schema.optionalKey(Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)))
})

/**
 * An update requires the exact signed release reviewed in Console.
 * @stability unstable
 * @category commands
 * @since 0.0.1
 */
export const releaseAction = Schema.Union([
  Schema.Struct({ action: Schema.Literal("check") }),
  Schema.Struct({ action: Schema.Literal("schedule"), approval, ...window }),
  Schema.Struct({ action: Schema.Literal("cancel"), version }),
  Schema.Struct({ action: Schema.Literal("apply"), version, approval }),
  Schema.Struct({ action: Schema.Literal("rollback"), version, approval })
])

/**
 * A pending request prevents submitting a second change.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const installation = Schema.Struct({ ...releaseStatus.fields, pending: Schema.Boolean })
