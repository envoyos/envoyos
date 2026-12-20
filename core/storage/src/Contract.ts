/**
 * Access scopes, audit events and safe storage failures.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { Transaction } from "@envoyos/database/Database"
import type { Conflict, Forbidden, Missing, QuotaExceeded, Unauthorized } from "@envoyos/sdk/Errors"
import type { OwnerId, PrincipalId } from "@envoyos/sdk/Identifiers"
import type { EffectDrizzleQueryError } from "drizzle-orm/effect-core"
import { Effect, Schema } from "effect"
import { randomUUID } from "node:crypto"

import { events } from "./maintenance/Schema.ts"

/**
 * The storage owner, acting principal and authorization check for each upload or access step. A check fails
 * `Unauthorized` when the session ended, `Forbidden` when the grant no longer admits the step, `Missing` when the
 * resource left the grant and `QuotaExceeded` when a share's own limits refuse the bytes.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Access = {
  app: string
  owner: OwnerId
  principal: string
  dropId?: string
  check: (
    tx: Transaction,
    mode: "reserve" | "complete" | "use",
    bytes: number
  ) => Effect.Effect<void, Unauthorized | Forbidden | Missing | Conflict | QuotaExceeded | EffectDrizzleQueryError>
}

/**
 * Records a storage change in the same transaction as the affected resource.
 *
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const event = Effect.fnUntraced(
  function*(tx: Transaction, app: string, owner: PrincipalId, kind: string, target: string, now: number) {
    yield* tx.insert(events).values({ id: randomUUID(), app, owner, kind, target, createdAt: now })
  }
)

/**
 * An invalid upload, quota violation, conflicting state or content verification failure. `Rejected` is the
 * scanner's malware verdict. `Unscannable` means a configured scanner could not read the file because it is larger
 * than `processingLimit`.
 *
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class UploadError extends Schema.TaggedError<UploadError>()("UploadError", {
  reason: Schema.Literals([
    "Invalid",
    "QuotaExceeded",
    "Conflict",
    "Incomplete",
    "Integrity",
    "Rejected",
    "Unscannable"
  ])
}) {}

/**
 * Per-file limit for buffered scanners and converters, in bytes.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const processingLimit = 16 * 1024 * 1024
