/**
 * Join an object snapshot to an independently archived database fence.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database } from "@envoyos/database/Database"
import { and, eq, sql } from "drizzle-orm"
import { Clock, Config, Effect, FileSystem, Schema } from "effect"
import { randomUUID } from "node:crypto"
import { join } from "node:path"

import * as Bundle from "./archive/Bundle.ts"
import * as Repository from "./archive/Repository.ts"
import * as Inventory from "./objects/Inventory.ts"
import { type database, identifier, RecoveryError, staged, verified } from "./RecoveryPoint.ts"
import { points } from "./Schema.ts"

const pending = (id: string) => and(eq(points.id, id), eq(points.state, "Pending"))

/**
 * Mark interrupted attempts separately from previously verified points.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const abandon = Effect.fnUntraced(function*(id: string) {
  const db = yield* Database

  yield* db.update(points).set({ state: "Unusable" }).where(pending(id))
})

/**
 * Read the migration that actually ran on this cluster.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const migration = Effect.gen(function*() {
  const db = yield* Database
  const { rows: [row] } = yield* db.execute<{ name: string }>(sql.raw(
    "select name from envoyos_metadata.migrations order by id desc limit 1"
  ))

  if (!row?.name) return yield* new RecoveryError({ reason: "Incomplete" })

  return row.name
})

/**
 * A random pending row in the physical backup ties the restore to the source deployment.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const stage = Effect.fn("Recovery.stage")(function*() {
  const db = yield* Database
  const id = randomUUID()
  const started = yield* Clock.currentTimeMillis
  const environment = yield* Config.NonEmptyString("ENVOYOS_ENVIRONMENT")
  const revision = yield* Config.NonEmptyString("ENVOYOS_REVISION")
  const image = yield* Config.schema(staged.fields.image, "ENVOYOS_IMAGE")
  const keyId = yield* Config.NonEmptyString("ENVOYOS_RECOVERY_KEY_ID")
  const schema = yield* migration

  yield* db.insert(points).values({ id, started, state: "Pending" })

  return yield* Effect.gen(function*() {
    const bundle = yield* Bundle.capture(id)
    const objects = yield* Inventory.capture()
    const record = { id, started, environment, revision, image, keyId, migration: schema, bundle, objects }
    const body = yield* Repository.seal(record)

    yield* Repository.publish(id + ".pending", body)

    return { id, targetTime: objects.targetTime }
  }).pipe(Effect.onExit((exit) => exit._tag === "Failure" ? abandon(id).pipe(Effect.orDie) : Effect.void))
})

/**
 * A completed pgBackRest backup must precede the exact inventory instant.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const finish = Effect.fn("Recovery.finish")(function*(id: string, evidence: typeof database.Type) {
  if (!Schema.is(identifier)(id)) return yield* new RecoveryError({ reason: "Invalid" })

  const fs = yield* FileSystem.FileSystem
  const db = yield* Database
  const path = join(yield* Repository.directory, id + ".pending")
  const body = yield* Repository.authenticate(yield* fs.readFileString(path))
  const input = yield* Schema.decodeUnknownEffect(Schema.fromJsonString(staged))(body)
  const at = yield* Clock.currentTimeMillis
  const point = yield* Schema.decodeUnknownEffect(verified)({
    ...input,
    format: 1,
    state: "Verified",
    database: evidence,
    verified: at
  })

  if (point.id !== id || point.migration !== (yield* migration)) return yield* new RecoveryError({ reason: "Conflict" })

  const signed = yield* Repository.seal(point)

  return yield* db.transaction(Effect.fnUntraced(function*(tx) {
    const rows = yield* tx.update(points).set({
      state: "Verified",
      target: Date.parse(evidence.targetTime),
      verified: at,
      backup: evidence.backupId,
      count: point.objects.count,
      bytes: point.objects.bytes,
      digest: point.objects.digest
    }).where(pending(id)).returning({ id: points.id })

    if (!rows.length) return yield* new RecoveryError({ reason: "Conflict" })

    yield* Repository.publish(id + ".json", signed)
    yield* Repository.read(id)

    return point
  }))
})
