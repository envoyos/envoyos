import { assert, describe, layer } from "@effect/vitest"
import { InvalidRequest } from "@envoyos/tide-domain/Errors"
import type { DeviceId } from "@envoyos/tide-domain/Ids"
import { and, eq } from "drizzle-orm"
import * as Effect from "effect/Effect"
import * as Option from "effect/Option"
import * as TestClock from "effect/testing/TestClock"
import { gunzipSync } from "node:zlib"
import { Captures } from "../../../../src/modules/capture/Captures.ts"
import { captures as capturesTable } from "../../../../src/modules/capture/tables.ts"
import { UserSettings } from "../../../../src/modules/settings/UserSettings.ts"
import { Database } from "../../../../src/platform/db/Database.ts"
import { ObjectStorage } from "../../../../src/platform/storage/ObjectStorage.ts"
import { responseRecord, upload } from "../../../fixtures/Captures.ts"
import { ownerFixture } from "../../../fixtures/Users.ts"
import { TestFeatures } from "../../../utils/TestFeatures.ts"

const device = "device_01m9d3xr80f8dr5gymwqvafe69" as DeviceId

layer(TestFeatures)("Captures", (it) => {
  describe("receive", () => {
    it.effect("keeps what tide reads, never a refused response, and says so", () =>
      Effect.gen(function*() {
        const captures = yield* Captures
        const storage = yield* ObjectStorage
        const db = yield* Database
        const { user } = yield* ownerFixture
        const records = [
          responseRecord("HomeTimeline"),
          responseRecord("contentPageQuery", { body: "{}" }),
          responseRecord("ViewerBadgeCounts", { body: "{}" }),
          responseRecord("grokAccountJwtQuery", { body: `{"token":"secret"}` })
        ]

        const receipt = yield* captures.receive(user.id, device, upload(records))
        const [row] = yield* db.select().from(capturesTable).where(
          eq(capturesTable.id, receipt.captureId as `capture_${string}`)
        )
        const stored = yield* storage.get(row!.storageKey)
        const kept = JSON.parse(gunzipSync(Option.getOrThrow(stored).body).toString("utf8"))

        assert.deepStrictEqual(
          { kept: receipt.kept, dropped: receipt.dropped, refused: receipt.refused, duplicate: receipt.duplicate },
          { kept: 2, dropped: 1, refused: 1, duplicate: false }
        )
        assert.deepStrictEqual(kept.records.map((record: { operation: string }) => record.operation), [
          "HomeTimeline",
          "contentPageQuery"
        ])
        assert.notInclude(JSON.stringify(kept), "secret")
        assert.match(
          row!.storageKey,
          new RegExp(`^users/${user.id}/captures/\\d{4}-\\d{2}-\\d{2}/${receipt.captureId}\\.json\\.gz$`)
        )
      }))

    it.effect("the stored batch carries its device and arrival time, for restoring its row from storage", () =>
      Effect.gen(function*() {
        const storage = yield* ObjectStorage
        const db = yield* Database
        const { user } = yield* ownerFixture

        const receipt = yield* (yield* Captures).receive(user.id, device, upload([responseRecord("HomeTimeline")]))
        const [row] = yield* db.select().from(capturesTable).where(
          eq(capturesTable.id, receipt.captureId as `capture_${string}`)
        )
        const stored = yield* storage.get(row!.storageKey)
        const { records: _records, ...envelope } = JSON.parse(gunzipSync(Option.getOrThrow(stored).body).toString())

        assert.deepStrictEqual(envelope, {
          batchId: envelope.batchId,
          extension: "0.1.0-test",
          deviceId: device,
          receivedAt: row!.receivedAt.epochMilliseconds
        })
      }))

    it.effect("a like's request: what it asked kept with the response", () =>
      Effect.gen(function*() {
        const storage = yield* ObjectStorage
        const db = yield* Database
        const { user } = yield* ownerFixture

        const receipt = yield* (yield* Captures).receive(user.id, device, upload([responseRecord("FavoriteTweet")]))
        const [row] = yield* db.select().from(capturesTable).where(
          eq(capturesTable.id, receipt.captureId as `capture_${string}`)
        )
        const stored = yield* storage.get(row!.storageKey)
        const kept = JSON.parse(gunzipSync(Option.getOrThrow(stored).body).toString("utf8"))

        assert.deepStrictEqual(kept.records[0].variables, { tweet_id: "2129997003614527921" })
      }))

    it.effect("the same batch twice: stored once, the second a duplicate", () =>
      Effect.gen(function*() {
        const captures = yield* Captures
        const db = yield* Database
        const { user } = yield* ownerFixture
        const batch = upload([responseRecord("HomeTimeline")], crypto.randomUUID())

        const first = yield* captures.receive(user.id, device, batch)
        const second = yield* captures.receive(user.id, device, batch)
        const rows = yield* db.select().from(capturesTable).where(eq(capturesTable.userId, user.id as `user_${string}`))

        assert.deepStrictEqual([second.captureId, second.duplicate, rows.length], [first.captureId, true, 1])
      }))

    it.effect("the same batch id from two users: each stores their own", () =>
      Effect.gen(function*() {
        const captures = yield* Captures
        const batchId = crypto.randomUUID()
        const first = yield* ownerFixture
        const second = yield* ownerFixture

        const a = yield* captures.receive(first.user.id, device, upload([responseRecord("HomeTimeline")], batchId))
        const b = yield* captures.receive(second.user.id, device, upload([responseRecord("HomeTimeline")], batchId))

        assert.deepStrictEqual([a.duplicate, b.duplicate, a.captureId === b.captureId], [false, false, false])
      }))

    it.effect("not gzip: InvalidRequest, body", () =>
      Effect.gen(function*() {
        const { user } = yield* ownerFixture

        const error = yield* (yield* Captures).receive(user.id, device, new TextEncoder().encode("{}")).pipe(
          Effect.flip
        )

        assert.deepStrictEqual(error, new InvalidRequest({ field: "body", problem: "invalid" }))
      }))

    it.effect("not a batch: InvalidRequest, batch", () =>
      Effect.gen(function*() {
        const { user } = yield* ownerFixture

        const error = yield* (yield* Captures).receive(user.id, device, upload([])).pipe(Effect.flip)

        assert.deepStrictEqual(error, new InvalidRequest({ field: "batch", problem: "invalid" }))
      }))
  })

  describe("sweep", () => {
    it.effect("a user keeping captures 30 days: older ones deleted with their stored batches, younger ones kept", () =>
      Effect.gen(function*() {
        const captures = yield* Captures
        const storage = yield* ObjectStorage
        const db = yield* Database
        const { user } = yield* ownerFixture
        yield* (yield* UserSettings).update(user.id, { captureRetentionDays: 30 })
        const old = yield* captures.receive(user.id, device, upload([responseRecord("HomeTimeline")]))
        yield* TestClock.adjust("20 days")
        const young = yield* captures.receive(user.id, device, upload([responseRecord("HomeTimeline")]))
        const [oldRow] = yield* db.select().from(capturesTable).where(
          eq(capturesTable.id, old.captureId as `capture_${string}`)
        )
        yield* TestClock.adjust("11 days")

        yield* captures.sweep
        const left = yield* db.select({ id: capturesTable.id }).from(capturesTable).where(
          and(eq(capturesTable.userId, user.id as `user_${string}`))
        )

        assert.deepStrictEqual(left.map((row) => row.id as string), [young.captureId as string])
        assert.deepStrictEqual(yield* storage.head(oldRow!.storageKey), Option.none())
      }))

    it.effect("a user who set no retention: a capture older than any retention still kept", () =>
      Effect.gen(function*() {
        const captures = yield* Captures
        const storage = yield* ObjectStorage
        const db = yield* Database
        const { user } = yield* ownerFixture
        const old = yield* captures.receive(user.id, device, upload([responseRecord("HomeTimeline")]))
        const [row] = yield* db.select().from(capturesTable).where(
          eq(capturesTable.id, old.captureId as `capture_${string}`)
        )
        yield* TestClock.adjust("45 days")

        yield* captures.sweep
        const left = yield* db.select({ id: capturesTable.id }).from(capturesTable).where(
          eq(capturesTable.userId, user.id as `user_${string}`)
        )

        assert.deepStrictEqual(left.map((each) => each.id as string), [old.captureId as string])
        assert.isTrue(Option.isSome(yield* storage.head(row!.storageKey)))
      }))
  })
})
