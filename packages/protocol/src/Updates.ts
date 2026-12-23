/**
 * Owner preferences and redacted signed update previews.
 * @stability unstable
 * @since 0.0.1
 */
import { applicationId, Uuid } from "@envoyos/sdk/Identifiers"
import { Schema } from "effect"

const mode = Schema.Literals(["manual", "patch", "stable", "beta", "pinned"])
const digest = Schema.String.check(Schema.isPattern(/^[a-f0-9]{64}$/))
const repository = Schema.String.check(
  Schema.isPattern(/^(?:[a-zA-Z0-9_-]{1,80}\/[a-zA-Z0-9_-][a-zA-Z0-9_.-]{0,99})?$/)
)

/**
 * When and how the host applies application updates. `hour` is local to `zone`. An override without a `mode` follows
 * the default `mode`, so changing the default later changes that app too.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const UpdatePolicy = Schema.Struct({
  mode,
  zone: Schema.NonEmptyString.check(Schema.isMaxLength(80)),
  hour: Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 23 })),
  frequency: Schema.Literals([1, 6, 12, 24]),
  overrides: Schema.Array(Schema.Struct({ slug: applicationId, mode: Schema.optionalKey(mode), repository })).check(
    Schema.isMaxLength(128)
  )
})

/**
 * An owner request to the host updater: change the policy, scan for releases or approve updates.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const UpdateRequest = Schema.Union([
  Schema.Struct({ action: Schema.Literal("policy"), policy: UpdatePolicy }),
  Schema.Struct({ action: Schema.Literal("scan") }),
  Schema.Struct({ action: Schema.Literal("updates"), approval: digest, scheduled: Schema.Boolean }),
  Schema.Struct({ action: Schema.Literal("unschedule") })
])

/**
 * Why an automatic update waits for the owner. `code` is stable for Console and tests; `message` is the sentence the
 * owner reads.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const UpdateHold = Schema.Struct({
  code: Schema.Literals([
    "Pinned",
    "Unhealthy",
    "Platform",
    "SchemaIncompatible",
    "SchemaChanged",
    "Database",
    "Network",
    "Permissions",
    "Settings",
    "Links",
    "Changes"
  ]),
  message: Schema.String
})

/**
 * One application release the host can install, identified by its approval digest. `blocked` is `null` when the
 * release may install without a review.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Candidate = Schema.Struct({
  slug: applicationId,
  id: Uuid,
  revision: Schema.Int,
  current: Schema.String,
  version: Schema.String,
  source: Schema.String,
  digest,
  notes: Schema.String,
  grants: Schema.Array(Schema.String),
  required: Schema.Array(Schema.String),
  removed: Schema.Array(Schema.String),
  blocked: Schema.NullOr(UpdateHold),
  automatic: Schema.Boolean,
  minimum: Schema.String,
  maximum: Schema.String
})

/**
 * A release whose update failed. Automatic updates try it again at the next window and stop after
 * {@link updateAttempts} attempts; an owner-approved update clears it.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const UpdateFailure = Schema.Struct({
  digest,
  attempts: Schema.Int.check(Schema.isGreaterThanOrEqualTo(1)),
  at: Schema.Int,
  message: Schema.String
})

/**
 * How many automatic attempts a failing release gets before it waits for the owner.
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const updateAttempts = 3

/**
 * The updater state the host reports and keeps in `updates.json`: its policy, the last scan, the pending candidates
 * and the releases whose update failed. `format` versions the file; another value is refused.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Updates = Schema.Struct({
  format: Schema.Literal(1),
  policy: UpdatePolicy,
  at: Schema.Int,
  platform: Schema.String,
  approval: digest,
  scheduled: Schema.Boolean,
  items: Schema.Array(Candidate),
  errors: Schema.Array(Schema.String),
  failures: Schema.Array(UpdateFailure)
})
