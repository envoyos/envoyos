import { DeviceId, type UserId } from "@envoyos/tide-domain/Ids"
import { eq } from "drizzle-orm"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Option from "effect/Option"
import * as Result from "effect/Result"
import * as Schema from "effect/Schema"
import { gunzipSync } from "node:zlib"
import { fromString, toUUID } from "typeid-js"
import { Database } from "../../platform/db/Database.ts"
import { ObjectStorage } from "../../platform/storage/ObjectStorage.ts"
import { captures } from "./tables.ts"

/**
 * Some stored batches name no device (stored before they carried one), and the restore wasn't given one to use.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class RestoreNeedsDevice
  extends Schema.TaggedError<RestoreNeedsDevice>("@envoyos/tide-server/CaptureRestore/RestoreNeedsDevice")(
    "RestoreNeedsDevice",
    { batches: Schema.Number }
  )
{}

/**
 * What a restore found and did (or, dry, would do).
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface RestoreReport {
  /** Objects under the user's `captures/` prefix. */
  readonly objects: number
  /** Batches the user already has a row for: left alone. */
  readonly present: number
  /** Rows made. */
  readonly restored: number
  /** Objects copied from another user's prefix to this user's. */
  readonly copied: number
  /** Objects that aren't a stored batch, by key, with why. Skipped; the rest still restore. */
  readonly broken: ReadonlyArray<{ readonly key: string; readonly why: string }>
}

// `users/<userId>/captures/<YYYY-MM-DD>/<captureId>.json.gz`, as `Captures.receive` stores a batch.
const KEY = /^users\/[^/]+\/captures\/(\d{4}-\d{2}-\d{2})\/(capture_[0-9a-z]{26})\.json\.gz$/

// The batch as stored: the records tide kept, and the envelope around them. `deviceId` and `receivedAt` are missing
// from batches stored before 2026-12-11.
const StoredBatch = Schema.Struct({
  batchId: Schema.String,
  extension: Schema.String,
  deviceId: Schema.optionalKey(DeviceId),
  receivedAt: Schema.optionalKey(Schema.Number),
  records: Schema.Array(Schema.Unknown)
})

// A capture id is a typeid over a UUIDv7, whose first 48 bits are its creation time in milliseconds: when it arrived.
const createdAt = (captureId: string) =>
  Number.parseInt(toUUID(fromString(captureId, "capture")).replaceAll("-", "").slice(0, 12), 16)

/**
 * Rebuilds a user's `captures` rows from the batches in object storage, so a reset database gets every raw capture
 * back: each stored batch the user has no row for gets one, `stored` and flagged `restored`, for a rebuild
 * (`bin/reparse.ts --status stored`) to parse. Restoring again adds nothing. With `fromUserId`, the batches are read
 * from that user's prefix (the same person under the id they had before a reset) and copied to this user's; the
 * originals stay.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class CaptureRestore extends Context.Service<CaptureRestore, {
  /**
   * Restores the user's captures. `deviceId` is the device for batches that don't name theirs; without it such
   * batches fail the whole restore with `RestoreNeedsDevice` before anything is written. `dryRun` reads everything
   * and writes nothing.
   */
  readonly restore: (options: {
    readonly userId: UserId
    readonly fromUserId?: UserId | undefined
    readonly deviceId?: DeviceId | undefined
    readonly dryRun: boolean
  }) => Effect.Effect<RestoreReport, RestoreNeedsDevice>
}>()("@envoyos/tide-server/CaptureRestore") {
  static readonly layer = Layer.effect(
    CaptureRestore,
    Effect.gen(function*() {
      const db = yield* Database
      const storage = yield* ObjectStorage

      const restore = Effect.fn("CaptureRestore.restore")(function*(options: {
        readonly userId: UserId
        readonly fromUserId?: UserId | undefined
        readonly deviceId?: DeviceId | undefined
        readonly dryRun: boolean
      }) {
        const from = options.fromUserId ?? options.userId
        const listed = yield* storage.list(`users/${from}/captures/`).pipe(Effect.orDie)
        const present = new Set(
          (yield* db.select({ batchId: captures.batchId }).from(captures)
            .where(eq(captures.userId, options.userId as `user_${string}`)).pipe(Effect.orDie))
            .map(({ batchId }) => batchId)
        )

        // Every batch read first, so a missing device fails the restore before anything is written.
        const broken: Array<{ readonly key: string; readonly why: string }> = []
        const missing: Array<{
          readonly key: string
          readonly day: string
          readonly captureId: string
          readonly bytes: number
          readonly batch: typeof StoredBatch.Type
        }> = []
        let already = 0
        for (const { bytes, key } of listed) {
          const parts = KEY.exec(key)
          if (parts === null) {
            broken.push({ key, why: "Not a stored batch's key" })
            continue
          }
          const object = yield* storage.get(key).pipe(Effect.orDie)
          if (Option.isNone(object)) {
            broken.push({ key, why: "Gone since it was listed" })
            continue
          }
          const json = Result.try(() => JSON.parse(gunzipSync(object.value.body).toString("utf8")) as unknown)
          if (Result.isFailure(json)) {
            broken.push({ key, why: "Not gzipped JSON" })
            continue
          }
          const batch = Schema.decodeUnknownResult(StoredBatch)(json.success)
          if (Result.isFailure(batch)) {
            broken.push({ key, why: "Not a stored batch" })
            continue
          }
          if (present.has(batch.success.batchId)) {
            already += 1
            continue
          }
          missing.push({ key, day: parts[1]!, captureId: parts[2]!, bytes, batch: batch.success })
        }

        const deviceless = missing.filter(({ batch }) => batch.deviceId === undefined).length
        if (deviceless > 0 && options.deviceId === undefined) {
          return yield* new RestoreNeedsDevice({ batches: deviceless })
        }

        if (options.dryRun) {
          return {
            objects: listed.length,
            present: already,
            restored: missing.length,
            copied: from === options.userId ? 0 : missing.length,
            broken
          } satisfies RestoreReport
        }

        let copied = 0
        let restored = 0
        for (const { batch, bytes, captureId, day, key } of missing) {
          const storageKey = `users/${options.userId}/captures/${day}/${captureId}.json.gz`
          // Read again rather than held: a user's batches together can be far larger than one is.
          if (from !== options.userId) {
            const object = yield* storage.get(key).pipe(Effect.orDie)
            if (Option.isNone(object)) {
              broken.push({ key, why: "Gone since it was listed" })
              continue
            }
            yield* storage.put(storageKey, object.value).pipe(Effect.orDie)
            copied += 1
          }
          yield* db.insert(captures).values({
            userId: options.userId as `user_${string}`,
            id: captureId as `capture_${string}`,
            deviceId: (batch.deviceId ?? options.deviceId!) as `device_${string}`,
            batchId: batch.batchId,
            extension: batch.extension,
            receivedAt: DateTime.makeUnsafe(batch.receivedAt ?? createdAt(captureId)),
            kept: batch.records.length,
            // What was dropped or refused on arrival isn't stored; quarantined records are counted again on parsing.
            dropped: 0,
            refused: 0,
            quarantined: 0,
            bytes,
            storageKey,
            status: "stored",
            attributed: false,
            flags: ["restored"]
          }).onConflictDoNothing().pipe(Effect.orDie)
          restored += 1
        }

        return { objects: listed.length, present: already, restored, copied, broken } satisfies RestoreReport
      })

      return CaptureRestore.of({ restore })
    })
  )
}
