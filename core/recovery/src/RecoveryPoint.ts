/**
 * Separate verified joint recovery points from partial transfers and database-only evidence.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Uuid } from "@envoyos/sdk/Identifiers"
import { Data, Schema } from "effect"

import { digest, inventory } from "./objects/Checkpoint.ts"

/**
 * Only fixed failure categories may reach the operator log.
 *
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class RecoveryError extends Data.TaggedError("RecoveryError")<{
  readonly reason: "Invalid" | "Signature" | "Incomplete" | "Isolation" | "Release" | "Review" | "Conflict" | "Archive"
}> {}

/**
 * Safe path component for all files associated with a checkpoint.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const identifier = Uuid

const count = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))

/**
 * Archive evidence from pgBackRest after a successful fence and WAL readback.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const database = Schema.Struct({
  backupId: Schema.String.check(Schema.isPattern(/^\d{8}-\d{6}F(?:_\d{8}-\d{6}[DI])?$/)),
  timeline: Schema.Int.check(Schema.isGreaterThan(0)),
  targetTime: inventory.fields.targetTime,
  lsn: inventory.fields.lsn,
  wal: Schema.String.check(Schema.isPattern(/^[0-9A-F]{24}$/))
})

/**
 * Bind encrypted configuration and deployable release to a stable file inventory.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const staged = Schema.Struct({
  id: identifier,
  started: count,
  environment: Schema.NonEmptyString,
  image: Schema.String.check(Schema.isPattern(/^[a-zA-Z0-9./:_-]+@sha256:[0-9a-f]{64}$/)),
  revision: Schema.NonEmptyString,
  migration: Schema.NonEmptyString,
  keyId: Schema.NonEmptyString,
  bundle: digest,
  objects: Schema.Struct({
    targetTime: inventory.fields.targetTime,
    lsn: inventory.fields.lsn,
    digest,
    count,
    bytes: count
  })
})

/**
 * Only signed and complete points can select a restore target.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const verified = Schema.Struct({
  ...staged.fields,
  format: Schema.Literal(1),
  state: Schema.Literal("Verified"),
  database,
  verified: count
}).check(Schema.makeFilter((point) =>
  point.objects.targetTime === point.database.targetTime &&
  Number.isFinite(Date.parse(point.database.targetTime)) &&
  point.database.timeline === Number.parseInt(point.database.wal.slice(0, 8), 16) &&
  point.verified >= point.started
))

/**
 * Recovery state transitions never promote a partial inventory.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const recoveryPoint = Schema.Union([
  Schema.Struct({ state: Schema.Literal("Pending"), id: identifier, started: count }),
  Schema.Struct({ state: Schema.Literal("Unusable"), id: identifier, started: count }),
  verified
])
