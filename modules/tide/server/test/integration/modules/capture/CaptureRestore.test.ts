import { assert, describe, layer } from "@effect/vitest"
import type { DeviceId, UserId } from "@envoyos/tide-domain/Ids"
import { eq } from "drizzle-orm"
import * as Effect from "effect/Effect"
import * as Option from "effect/Option"
import { gzipSync } from "node:zlib"
import { CaptureParsing } from "../../../../src/modules/capture/CaptureParsing.ts"
import { CaptureRestore, RestoreNeedsDevice } from "../../../../src/modules/capture/CaptureRestore.ts"
import { Captures } from "../../../../src/modules/capture/Captures.ts"
import { captures } from "../../../../src/modules/capture/tables.ts"
import { posts } from "../../../../src/modules/posts/tables.ts"
import { Database } from "../../../../src/platform/db/Database.ts"
import { ObjectStorage } from "../../../../src/platform/storage/ObjectStorage.ts"
import { captureIdAt, responseRecord, upload } from "../../../fixtures/Captures.ts"
import { ownerFixture } from "../../../fixtures/Users.ts"
import { TestFeatures } from "../../../utils/TestFeatures.ts"

const uploader = "device_01m9d3xr80f8dr5gymwqvafe69" as DeviceId
const restorer = "device_01m9d3xr80f8dr5gymwqvafe70" as DeviceId

const DECEMBER_10 = Date.UTC(2026, 11, 10, 9)

layer(TestFeatures)("CaptureRestore", (it) => {
  describe("restore", () => {
    it.effect("a batch stored with no row: a stored row like receiving made, flagged restored", () =>
      Effect.gen(function*() {
        const db = yield* Database
        const { user } = yield* ownerFixture
        const receipt = yield* (yield* Captures).receive(user.id, uploader, upload([responseRecord("HomeTimeline")]))
        const [received] = yield* db.delete(captures).where(eq(captures.id, receipt.captureId as `capture_${string}`))
          .returning()

        const report = yield* (yield* CaptureRestore).restore({ userId: user.id, dryRun: false })
        const [restored] = yield* db.select().from(captures).where(eq(captures.userId, user.id as `user_${string}`))

        assert.deepStrictEqual(report, { objects: 1, present: 0, restored: 1, copied: 0, broken: [] })
        assert.deepStrictEqual(restored, {
          ...received!,
          dropped: 0,
          refused: 0,
          quarantined: 0,
          status: "stored",
          parsedAt: null,
          parserVersion: null,
          error: null,
          attributed: false,
          accountIds: [],
          capturedFrom: null,
          capturedTo: null,
          flags: ["restored"]
        })
      }))

    it.effect("restored again: nothing more", () =>
      Effect.gen(function*() {
        const db = yield* Database
        const { user } = yield* ownerFixture
        const receipt = yield* (yield* Captures).receive(user.id, uploader, upload([responseRecord("HomeTimeline")]))
        yield* db.delete(captures).where(eq(captures.id, receipt.captureId as `capture_${string}`))
        yield* (yield* CaptureRestore).restore({ userId: user.id, dryRun: false })

        const report = yield* (yield* CaptureRestore).restore({ userId: user.id, dryRun: false })

        assert.deepStrictEqual(report, { objects: 1, present: 1, restored: 0, copied: 0, broken: [] })
      }))

    it.effect("a dry run: the same counts, nothing written", () =>
      Effect.gen(function*() {
        const db = yield* Database
        const { user } = yield* ownerFixture
        const receipt = yield* (yield* Captures).receive(user.id, uploader, upload([responseRecord("HomeTimeline")]))
        yield* db.delete(captures).where(eq(captures.id, receipt.captureId as `capture_${string}`))

        const report = yield* (yield* CaptureRestore).restore({ userId: user.id, dryRun: true })
        const rows = yield* db.select().from(captures).where(eq(captures.userId, user.id as `user_${string}`))

        assert.deepStrictEqual([report, rows], [{ objects: 1, present: 0, restored: 1, copied: 0, broken: [] }, []])
      }))

    it.effect("a batch stored before batches named their device, no device given: RestoreNeedsDevice, nothing written", () =>
      Effect.gen(function*() {
        const storage = yield* ObjectStorage
        const db = yield* Database
        const { user } = yield* ownerFixture
        yield* storage.put(`users/${user.id}/captures/2026-12-10/${captureIdAt(DECEMBER_10)}.json.gz`, {
          body: upload([responseRecord("HomeTimeline")]),
          contentType: "application/gzip"
        })

        const error = yield* Effect.flip((yield* CaptureRestore).restore({ userId: user.id, dryRun: false }))
        const rows = yield* db.select().from(captures).where(eq(captures.userId, user.id as `user_${string}`))

        assert.deepStrictEqual([error, rows], [new RestoreNeedsDevice({ batches: 1 }), []])
      }))

    it.effect("a batch stored before batches named their device, a device given: that device, arrived when its id was made", () =>
      Effect.gen(function*() {
        const storage = yield* ObjectStorage
        const db = yield* Database
        const { user } = yield* ownerFixture
        yield* storage.put(`users/${user.id}/captures/2026-12-10/${captureIdAt(DECEMBER_10)}.json.gz`, {
          body: upload([responseRecord("HomeTimeline")]),
          contentType: "application/gzip"
        })

        yield* (yield* CaptureRestore).restore({ userId: user.id, deviceId: restorer, dryRun: false })
        const [row] = yield* db.select().from(captures).where(eq(captures.userId, user.id as `user_${string}`))

        assert.deepStrictEqual(
          [row?.id, row?.deviceId, row?.receivedAt.epochMilliseconds, row?.extension, row?.kept],
          [captureIdAt(DECEMBER_10), restorer, DECEMBER_10, "0.1.0-test", 1]
        )
      }))

    it.effect("from the user's id before a reset: copied under this user's prefix, the original kept", () =>
      Effect.gen(function*() {
        const storage = yield* ObjectStorage
        const db = yield* Database
        const { user: before } = yield* ownerFixture
        const { user: after } = yield* ownerFixture
        const receipt = yield* (yield* Captures).receive(before.id, uploader, upload([responseRecord("HomeTimeline")]))
        const [original] = yield* db.select().from(captures)
          .where(eq(captures.id, receipt.captureId as `capture_${string}`))

        const report = yield* (yield* CaptureRestore).restore({
          userId: after.id,
          fromUserId: before.id,
          dryRun: false
        })
        const [row] = yield* db.select().from(captures).where(eq(captures.userId, after.id as `user_${string}`))

        assert.deepStrictEqual(report, { objects: 1, present: 0, restored: 1, copied: 1, broken: [] })
        assert.strictEqual(row?.storageKey, original!.storageKey.replace(before.id, after.id))
        assert.deepStrictEqual(
          [yield* storage.get(row!.storageKey), Option.isSome(yield* storage.get(original!.storageKey))],
          [yield* storage.get(original!.storageKey), true]
        )
      }))

    it.effect("an object that isn't a stored batch: reported, the others restored", () =>
      Effect.gen(function*() {
        const storage = yield* ObjectStorage
        const db = yield* Database
        const { user } = yield* ownerFixture
        const receipt = yield* (yield* Captures).receive(user.id, uploader, upload([responseRecord("HomeTimeline")]))
        yield* db.delete(captures).where(eq(captures.id, receipt.captureId as `capture_${string}`))
        const key = `users/${user.id}/captures/2026-12-10/${captureIdAt(DECEMBER_10)}.json.gz`
        yield* storage.put(key, { body: gzipSync("not json"), contentType: "application/gzip" })

        const report = yield* (yield* CaptureRestore).restore({ userId: user.id, dryRun: false })

        assert.deepStrictEqual(report, {
          objects: 2,
          present: 0,
          restored: 1,
          copied: 0,
          broken: [{ key, why: "Not gzipped JSON" }]
        })
      }))

    it.effect("restored, then parsed: the same posts as when it was received", () =>
      Effect.gen(function*() {
        const db = yield* Database
        const parsing = yield* CaptureParsing
        const { user: received } = yield* ownerFixture
        const { user: restored } = yield* ownerFixture
        const receipt = yield* (yield* Captures).receive(
          received.id,
          uploader,
          upload([responseRecord("HomeTimeline")])
        )
        yield* parsing.parse(received.id, receipt.captureId)
        const postsOf = (userId: UserId) =>
          db.select({ xPostId: posts.xPostId }).from(posts).where(eq(posts.userId, userId as `user_${string}`))
            .orderBy(posts.xPostId)

        yield* (yield* CaptureRestore).restore({ userId: restored.id, fromUserId: received.id, dryRun: false })
        yield* parsing.parse(restored.id, receipt.captureId)

        const [before, after] = [yield* postsOf(received.id), yield* postsOf(restored.id)]
        assert.isAbove(before.length, 0)
        assert.deepStrictEqual(after, before)
      }))
  })
})
