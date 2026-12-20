/**
 * Independently verify remote bytes and inventory coverage before a restore drill.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Clock, Effect, Schema } from "effect"

import * as Bundle from "./archive/Bundle.ts"
import * as Repository from "./archive/Repository.ts"
import * as Inventory from "./objects/Inventory.ts"
import { identifier, RecoveryError } from "./RecoveryPoint.ts"

/**
 * Require matching file counts, byte counts and the exact inventory boundary.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const verify = Effect.fn("Recovery.verifyPoint")(function*(id: string) {
  const point = yield* Repository.read(id)
  const kit = yield* Bundle.open(point)
  const actual = yield* Inventory.verify(point.objects.digest)

  if (
    actual.targetTime !== point.database.targetTime || actual.lsn !== point.objects.lsn ||
    actual.count !== point.objects.count || actual.bytes !== point.objects.bytes
  ) {
    return yield* new RecoveryError({ reason: "Incomplete" })
  }

  return { id, kit, objects: actual }
})

/**
 * Rehearsal reports never include account, object or credential details.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const drill = Schema.Struct({
  id: identifier,
  started: Schema.Int,
  finished: Schema.Int,
  healthy: Schema.Boolean
})

/**
 * Report the measured joint restore horizon independently of newer, database-only WAL.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const evidence = Effect.fnUntraced(function*(input: typeof drill.Type) {
  const now = yield* Clock.currentTimeMillis
  const point = yield* Repository.read(input.id)
  const target = Date.parse(point.database.targetTime)

  if (input.started < target || input.finished < input.started || input.finished > now + 30000) {
    return yield* new RecoveryError({ reason: "Invalid" })
  }

  return {
    kind: "drill" as const,
    at: input.finished,
    point: input.id,
    healthy: input.healthy,
    duration: input.finished - input.started,
    databaseLoss: input.started - target,
    objectLoss: input.started - Date.parse(point.objects.targetTime)
  }
})
