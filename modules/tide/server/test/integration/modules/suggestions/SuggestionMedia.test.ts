import { assert, describe, layer } from "@effect/vitest"
import { Database } from "@envoyos/database/Database"
import { usage } from "@envoyos/storage/uploads/Quota"
import { quotas } from "@envoyos/storage/uploads/Schema"
import { Conflict, InvalidRequest } from "@envoyos/tide-domain/Errors"
import type { DeviceId, XPostId } from "@envoyos/tide-domain/Ids"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import { FetchHttpClient, HttpBody, HttpClient } from "effect/http"
import * as Layer from "effect/Layer"
import * as Option from "effect/Option"
import * as TestClock from "effect/testing/TestClock"
import { fromString, toUUID } from "typeid-js"
import { AppConfig } from "../../../../src/config/AppConfig.ts"
import { Accounts } from "../../../../src/modules/accounts/Accounts.ts"
import { SuggestionMedia } from "../../../../src/modules/suggestions/SuggestionMedia.ts"
import { Suggestions } from "../../../../src/modules/suggestions/Suggestions.ts"
import { ObjectStorage } from "../../../../src/platform/storage/ObjectStorage.ts"
import { accountInput } from "../../../fixtures/Accounts.ts"
import { plainPost } from "../../../fixtures/Posts.ts"
import { ownerFixture } from "../../../fixtures/Users.ts"
import { savePosts } from "../../../utils/TestCaptures.ts"
import { TestFeatures } from "../../../utils/TestFeatures.ts"
import { IMAGE } from "../../../utils/TestHttp.ts"
import { keyOfSignedUrl } from "../../../utils/TestStores.ts"

const USER = { kind: "owner" } as const
const CYCLE = { kind: "cycle", deviceId: "device_01m9d3xr80f8dr5gymwqvafe69" as DeviceId } as const
const TARGET = "2130361566247735634" as XPostId
// A GIF's header: what the file really is when it was announced as a PNG.
const GIF = new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 1, 0, 1, 0, 0, 0, 0])

layer(TestFeatures)("SuggestionMedia", (it) => {
  describe("upload and confirm", () => {
    it.effect("native files and pending signed uploads share the operator limit", () =>
      Effect.gen(function*() {
        const { user } = yield* ownerFixture
        const db = yield* Database
        const owner = toUUID(fromString(user.id, "user"))
        const storage = yield* ObjectStorage
        const media = yield* SuggestionMedia
        const account = yield* (yield* Accounts).create(user.id, accountInput("sample123"))
        const made = (yield* (yield* Suggestions).create(
          user.id,
          USER,
          { account: account.id, kind: "visual", draft: { kind: "visual", brief: "A chart" } },
          { dryRun: false }
        )).suggestion
        const file = { contentType: "image/png" as const, bytes: IMAGE.length }
        const key = `users/${user.id}/profile/avatar.jpg`
        const read = db.transaction((tx) => usage(tx, "tide", owner))
        yield* db.insert(quotas).values({ app: "tide", owner, limitBytes: IMAGE.length })
        yield* storage.put(key, { body: IMAGE, contentType: "image/png" })
        yield* storage.put(key, { body: IMAGE, contentType: "image/png" })
        assert.deepStrictEqual(yield* read, { stored: IMAGE.length, reserved: 0 })
        assert.deepStrictEqual(
          yield* Effect.flip(media.upload(user.id, made.id, file)),
          new Conflict({ reason: "storageFull" })
        )
        yield* storage.delete(key)

        const upload = yield* media.upload(user.id, made.id, file)
        assert.deepStrictEqual(yield* read, { stored: 0, reserved: IMAGE.length })
        assert.strictEqual(
          (yield* Effect.flip(storage.put(key, { body: IMAGE, contentType: "image/png" }))).operation,
          "quota"
        )
        const signedPut = (body: Uint8Array) =>
          HttpClient.put(upload.url, { body: HttpBody.uint8Array(body, "image/png") }).pipe(
            Effect.provide(FetchHttpClient.layer)
          )
        assert.strictEqual((yield* signedPut(IMAGE)).status, 200)
        yield* media.confirm(user.id, USER, made.id, upload.mediaId, 0)
        assert.deepStrictEqual(yield* read, { stored: IMAGE.length, reserved: 0 })
        const pending = keyOfSignedUrl(upload.url)
        assert.deepStrictEqual(yield* storage.head(pending), Option.none())

        // The URL remains valid for five minutes. A second PUT cannot replace the image after inspection.
        yield* signedPut(new Uint8Array(IMAGE.length))
        const published = yield* storage.get(pending.replace(/\.pending$/, ""))
        assert.deepStrictEqual(Option.getOrThrow(published).body, IMAGE)
      }))

    it.effect("confirmed by the owner: in the owner's version, copied from the author's draft", () =>
      Effect.gen(function*() {
        const media = yield* SuggestionMedia
        const storage = yield* ObjectStorage
        const { user } = yield* ownerFixture
        const account = yield* (yield* Accounts).create(user.id, accountInput("sample123"))
        const made = (yield* (yield* Suggestions).create(
          user.id,
          CYCLE,
          { account: account.id, kind: "visual", draft: { kind: "visual", brief: "A chart" } },
          { dryRun: false }
        )).suggestion

        const upload = yield* media.upload(user.id, made.id, { contentType: "image/png", bytes: IMAGE.length })
        yield* storage.put(keyOfSignedUrl(upload.url), { body: IMAGE, contentType: "image/png" })
        const confirmed = yield* media.confirm(user.id, USER, made.id, upload.mediaId, 0)

        assert.deepStrictEqual(
          [confirmed.draft, confirmed.yourDraft],
          [{ kind: "visual", brief: "A chart" }, { kind: "visual", brief: "A chart", media: [upload.mediaId] }]
        )
        assert.match(
          keyOfSignedUrl(upload.url),
          new RegExp(`^users/${user.id}/suggestions/${made.id}/${upload.mediaId}\\.png\\.pending$`)
        )
      }))

    it.effect("confirmed by the cycle on its proposal, on a thread's second part: in its own draft, there", () =>
      Effect.gen(function*() {
        const media = yield* SuggestionMedia
        const storage = yield* ObjectStorage
        const { user } = yield* ownerFixture
        const account = yield* (yield* Accounts).create(user.id, accountInput("sample123"))
        const made = (yield* (yield* Suggestions).create(
          user.id,
          CYCLE,
          {
            account: account.id,
            kind: "thread",
            draft: { kind: "thread", parts: [{ text: "One" }, { text: "Two" }] }
          },
          { dryRun: false }
        )).suggestion

        const upload = yield* media.upload(user.id, made.id, { contentType: "image/png", bytes: IMAGE.length })
        yield* storage.put(keyOfSignedUrl(upload.url), { body: IMAGE, contentType: "image/png" })
        const confirmed = yield* media.confirm(user.id, CYCLE, made.id, upload.mediaId, 1)

        assert.deepStrictEqual(
          [confirmed.draft, confirmed.yourDraft],
          [{ kind: "thread", parts: [{ text: "One" }, { text: "Two", media: [upload.mediaId] }] }, null]
        )
      }))

    it.effect("an image for a reply: InvalidRequest, mediaId", () =>
      Effect.gen(function*() {
        const media = yield* SuggestionMedia
        const storage = yield* ObjectStorage
        const { user } = yield* ownerFixture
        const account = yield* (yield* Accounts).create(user.id, accountInput("sample123"))
        yield* savePosts(user.id, [plainPost({ id: TARGET })])
        const made = (yield* (yield* Suggestions).create(
          user.id,
          CYCLE,
          { account: account.id, kind: "reply", draft: { kind: "reply", angle: "Ask how" }, targetPostId: TARGET },
          { dryRun: false }
        )).suggestion

        const upload = yield* media.upload(user.id, made.id, { contentType: "image/png", bytes: IMAGE.length })
        yield* storage.put(keyOfSignedUrl(upload.url), { body: IMAGE, contentType: "image/png" })
        const error = yield* media.confirm(user.id, USER, made.id, upload.mediaId, 0).pipe(Effect.flip)

        assert.deepStrictEqual(error, new InvalidRequest({ field: "mediaId", problem: "notAllowed" }))
      }))

    it.effect("a GIF uploaded as a PNG: refused at confirm, the file deleted", () =>
      Effect.gen(function*() {
        const media = yield* SuggestionMedia
        const storage = yield* ObjectStorage
        const { user } = yield* ownerFixture
        const account = yield* (yield* Accounts).create(user.id, accountInput("sample123"))
        const made = (yield* (yield* Suggestions).create(
          user.id,
          USER,
          { account: account.id, kind: "visual", draft: { kind: "visual", brief: "A chart" } },
          { dryRun: false }
        )).suggestion
        const upload = yield* media.upload(user.id, made.id, { contentType: "image/png", bytes: GIF.length })
        yield* storage.put(keyOfSignedUrl(upload.url), { body: GIF, contentType: "image/png" })

        const error = yield* media.confirm(user.id, USER, made.id, upload.mediaId, 0).pipe(Effect.flip)

        assert.deepStrictEqual(error, new InvalidRequest({ field: "media", problem: "invalid" }))
        assert.deepStrictEqual(yield* storage.head(keyOfSignedUrl(upload.url)), Option.none())
      }))

    it.effect("confirmed before uploading: InvalidRequest, missing", () =>
      Effect.gen(function*() {
        const media = yield* SuggestionMedia
        const { user } = yield* ownerFixture
        const account = yield* (yield* Accounts).create(user.id, accountInput("sample123"))
        const made = (yield* (yield* Suggestions).create(
          user.id,
          USER,
          { account: account.id, kind: "visual", draft: { kind: "visual", brief: "A chart" } },
          { dryRun: false }
        )).suggestion
        const upload = yield* media.upload(user.id, made.id, { contentType: "image/png", bytes: 100 })

        const error = yield* media.confirm(user.id, USER, made.id, upload.mediaId, 0).pipe(Effect.flip)

        assert.deepStrictEqual(error, new InvalidRequest({ field: "media", problem: "missing" }))
      }))

    it.effect("a PNG over 5 MB: InvalidRequest, outOfRange", () =>
      Effect.gen(function*() {
        const { user } = yield* ownerFixture
        const account = yield* (yield* Accounts).create(user.id, accountInput("sample123"))
        const made = (yield* (yield* Suggestions).create(
          user.id,
          USER,
          { account: account.id, kind: "visual", draft: { kind: "visual", brief: "A chart" } },
          { dryRun: false }
        )).suggestion

        const error = yield* (yield* SuggestionMedia).upload(user.id, made.id, {
          contentType: "image/png",
          bytes: 5_000_001
        })
          .pipe(Effect.flip)

        assert.deepStrictEqual(error, new InvalidRequest({ field: "bytes", problem: "outOfRange" }))
      }))

    it.effect("a fifth image: Conflict, mediaLimit", () =>
      Effect.gen(function*() {
        const media = yield* SuggestionMedia
        const { user } = yield* ownerFixture
        const account = yield* (yield* Accounts).create(user.id, accountInput("sample123"))
        const made = (yield* (yield* Suggestions).create(
          user.id,
          USER,
          { account: account.id, kind: "visual", draft: { kind: "visual", brief: "A chart" } },
          { dryRun: false }
        )).suggestion
        for (let n = 0; n < 4; n++) yield* media.upload(user.id, made.id, { contentType: "image/png", bytes: 100 })

        const error = yield* media.upload(user.id, made.id, { contentType: "image/png", bytes: 100 }).pipe(Effect.flip)

        assert.deepStrictEqual(error, new Conflict({ reason: "mediaLimit" }))
      }))

    it.effect("the user's storage full: Conflict, storageFull", () =>
      Effect.gen(function*() {
        const config = yield* AppConfig
        const { user } = yield* ownerFixture
        const account = yield* (yield* Accounts).create(user.id, accountInput("sample123"))
        const made = (yield* (yield* Suggestions).create(
          user.id,
          USER,
          { account: account.id, kind: "visual", draft: { kind: "visual", brief: "A chart" } },
          { dryRun: false }
        )).suggestion
        // The suite's layers are shared by reference: `Layer.fresh` builds a SuggestionMedia that reads this limit.
        const small = Layer.succeed(AppConfig, { ...config, limits: { ...config.limits, storageBytesPerUser: 1000 } })

        const error = yield* Effect.gen(function*() {
          return yield* (yield* SuggestionMedia).upload(user.id, made.id, { contentType: "image/png", bytes: 2000 })
        }).pipe(Effect.provide(Layer.fresh(SuggestionMedia.layer).pipe(Layer.provide(small))), Effect.flip)

        assert.deepStrictEqual(error, new Conflict({ reason: "storageFull" }))
      }))

    it.effect("another user's suggestion: NotFound", () =>
      Effect.gen(function*() {
        const owner = yield* ownerFixture
        const other = yield* ownerFixture
        const account = yield* (yield* Accounts).create(owner.user.id, accountInput("sample123"))
        const made = (yield* (yield* Suggestions).create(
          owner.user.id,
          USER,
          { account: account.id, kind: "visual", draft: { kind: "visual", brief: "A chart" } },
          { dryRun: false }
        )).suggestion

        const error = yield* (yield* SuggestionMedia).upload(other.user.id, made.id, {
          contentType: "image/png",
          bytes: 100
        })
          .pipe(Effect.flip)

        assert.strictEqual(error._tag, "NotFound")
      }))
  })

  describe("sweep", () => {
    it.effect("an upload never confirmed, after an hour: forgotten", () =>
      Effect.gen(function*() {
        const media = yield* SuggestionMedia
        const { user } = yield* ownerFixture
        const account = yield* (yield* Accounts).create(user.id, accountInput("sample123"))
        const made = (yield* (yield* Suggestions).create(
          user.id,
          USER,
          { account: account.id, kind: "visual", draft: { kind: "visual", brief: "A chart" } },
          { dryRun: false }
        )).suggestion
        const upload = yield* media.upload(user.id, made.id, { contentType: "image/png", bytes: 100 })

        yield* TestClock.adjust(Duration.minutes(61))
        yield* media.sweep
        const error = yield* media.confirm(user.id, USER, made.id, upload.mediaId, 0).pipe(Effect.flip)

        assert.strictEqual(error._tag, "NotFound")
      }))

    it.effect("a skipped draft's image, a week later: deleted with its file", () =>
      Effect.gen(function*() {
        const media = yield* SuggestionMedia
        const storage = yield* ObjectStorage
        const lifecycle = yield* Suggestions
        const { user } = yield* ownerFixture
        const account = yield* (yield* Accounts).create(user.id, accountInput("sample123"))
        const made = (yield* lifecycle.create(
          user.id,
          USER,
          { account: account.id, kind: "visual", draft: { kind: "visual", brief: "A chart" } },
          { dryRun: false }
        )).suggestion
        const upload = yield* media.upload(user.id, made.id, { contentType: "image/png", bytes: IMAGE.length })
        yield* storage.put(keyOfSignedUrl(upload.url), { body: IMAGE, contentType: "image/png" })
        yield* media.confirm(user.id, USER, made.id, upload.mediaId, 0)
        yield* lifecycle.skip(user.id, USER, made.id, ["other"], undefined)

        yield* TestClock.adjust(Duration.days(8))
        yield* media.sweep

        assert.deepStrictEqual(yield* storage.head(keyOfSignedUrl(upload.url).replace(/\.pending$/, "")), Option.none())
      }))

    it.effect("a skipped draft's image, after six days: kept", () =>
      Effect.gen(function*() {
        const media = yield* SuggestionMedia
        const storage = yield* ObjectStorage
        const lifecycle = yield* Suggestions
        const { user } = yield* ownerFixture
        const account = yield* (yield* Accounts).create(user.id, accountInput("sample123"))
        const made = (yield* lifecycle.create(
          user.id,
          USER,
          { account: account.id, kind: "visual", draft: { kind: "visual", brief: "A chart" } },
          { dryRun: false }
        )).suggestion
        const upload = yield* media.upload(user.id, made.id, { contentType: "image/png", bytes: IMAGE.length })
        yield* storage.put(keyOfSignedUrl(upload.url), { body: IMAGE, contentType: "image/png" })
        yield* media.confirm(user.id, USER, made.id, upload.mediaId, 0)
        yield* lifecycle.skip(user.id, USER, made.id, ["other"], undefined)

        yield* TestClock.adjust(Duration.days(6))
        yield* media.sweep

        assert.isTrue(Option.isSome(yield* storage.head(keyOfSignedUrl(upload.url).replace(/\.pending$/, ""))))
      }))
  })
})
