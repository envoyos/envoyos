/**
 * Owner actions and non-secret recovery point metadata.
 * @stability unstable
 * @since 0.0.1
 */
import { applicationId, InstallationId, Uuid } from "@envoyos/sdk/Identifiers"
import { Schema } from "effect"

const uuid = Uuid
const target = { id: InstallationId, slug: applicationId, revision: Schema.Int }

/**
 * An owner request to snapshot, restore or repair the restore of one application.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const PointRequest = Schema.Union([
  Schema.Struct({ ...target, action: Schema.Literal("snapshot") }),
  Schema.Struct({ ...target, action: Schema.Literal("repairRestore"), ticket: uuid, confirm: applicationId }),
  Schema.Struct({ ...target, action: Schema.Literal("restore"), point: uuid, confirm: applicationId })
])

/**
 * One restore point of an application.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Point = Schema.Struct({
  id: InstallationId,
  slug: applicationId,
  point: uuid,
  version: Schema.NonEmptyString,
  at: Schema.Int,
  reason: Schema.Literals(["manual", "update", "safety"]),
  bytes: Schema.Int
})

/**
 * Restore points of an application.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Points = Schema.Array(Point)

/**
 * Estimate free bytes needed for a safety copy, replacement and rollback.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export function restoreBytes(currentBytes: number, pointBytes: number) {
  return currentBytes + 2 * Math.max(currentBytes, pointBytes) + 67108864
}

/**
 * Public recovery progress for one installation. Never includes settings or payloads.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const RestoreReceipt = Schema.Struct({
  ...target,
  ticket: uuid,
  point: uuid,
  at: Schema.Int,
  generation: Schema.Int,
  candidate: Schema.Int,
  requiredBytes: Schema.Int,
  stage: Schema.Literals([
    "checking",
    "frozen",
    "copying",
    "swapping",
    "migrating",
    "reconciling",
    "verifying",
    "activating",
    "complete",
    "recovering",
    "recovered",
    "blocked"
  ]),
  scheduled: Schema.Int,
  removed: Schema.Int,
  suppressed: Schema.Int,
  uncertain: Schema.Int,
  quarantined: Schema.Int
})

/**
 * Report whether the application must stay locked for recovery.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export function restoreActive(stage: typeof RestoreReceipt.Type["stage"]) {
  return stage !== "complete" && stage !== "recovered"
}
