import { assert, describe, layer } from "@effect/vitest"
import { NotFound } from "@envoyos/tide-domain/Errors"
import type { MediaId } from "@envoyos/tide-domain/Ids"
import { XPost } from "@envoyos/tide-domain/x/XPost"
import { eq } from "drizzle-orm"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Option from "effect/Option"
import { AppConfig } from "../../../../src/config/AppConfig.ts"
import { Accounts } from "../../../../src/modules/accounts/Accounts.ts"
import { CopyOwnMedia } from "../../../../src/modules/media/CopyOwnMedia.ts"
import { StoredMedia } from "../../../../src/modules/media/StoredMedia.ts"
import { storedMedia } from "../../../../src/modules/media/tables.ts"
import { Database } from "../../../../src/platform/db/Database.ts"
import { ObjectStorage } from "../../../../src/platform/storage/ObjectStorage.ts"
import { accountInput } from "../../../fixtures/Accounts.ts"
import { readOf, responseRecord } from "../../../fixtures/Captures.ts"
import { ownerFixture } from "../../../fixtures/Users.ts"
import { ingest } from "../../../utils/TestCaptures.ts"
import { TestFeatures } from "../../../utils/TestFeatures.ts"
import { GONE, IMAGE } from "../../../utils/TestHttp.ts"

// @austingriffith's thread in the `TweetDetail` fixture: their posts with one, two, two and one images.
const AUTHOR = { id: "2024211", handle: "austingriffith" }
const thread = readOf([responseRecord("TweetDetail")]).posts
  .map(({ post }) => post)
  .filter((post) => post.authorId === AUTHOR.id)
const TWO_PHOTOS = thread[1]!

layer(TestFeatures)("StoredMedia", (it) => {
  describe("copyPost", () => {
    it.effect("a post with two photos: both copied under the user's prefix", () =>
      Effect.gen(function*() {
        const db = yield* Database
        const storage = yield* ObjectStorage
        const { user } = yield* ownerFixture

        const result = yield* (yield* StoredMedia).copyPost(user.id, TWO_PHOTOS)
        const rows = yield* db.select().from(storedMedia).where(eq(storedMedia.userId, user.id as `user_${string}`))
          .orderBy(storedMedia.n)
        const stored = yield* Effect.forEach(rows, (row) => storage.head(row.key))

        assert.deepStrictEqual(result, { copied: 2, limited: false })
        assert.deepStrictEqual(
          rows.map((row) => [row.key, row.bytes, row.contentType]),
          [1, 2].map((n) => [`users/${user.id}/posts/${TWO_PHOTOS.id}/${n}.png`, IMAGE.length, "image/png"])
        )
        assert.deepStrictEqual(stored.map(Option.isSome), [true, true])
      }))

    it.effect("a post copied before: nothing copied again", () =>
      Effect.gen(function*() {
        const media = yield* StoredMedia
        const { user } = yield* ownerFixture
        yield* media.copyPost(user.id, TWO_PHOTOS)

        const again = yield* media.copyPost(user.id, TWO_PHOTOS)

        assert.deepStrictEqual(again, { copied: 0, limited: false })
      }))

    it.effect("an image X no longer has: skipped, the rest copied", () =>
      Effect.gen(function*() {
        const { user } = yield* ownerFixture
        const post = new XPost({
          ...TWO_PHOTOS,
          media: TWO_PHOTOS.media.map((media, n) => n === 0 && media.kind === "photo" ? { ...media, url: GONE } : media)
        })

        const result = yield* (yield* StoredMedia).copyPost(user.id, post)

        assert.deepStrictEqual(result, { copied: 1, limited: false })
      }))

    it.effect("the user's storage full after the first image: the copy stops there", () =>
      Effect.gen(function*() {
        const config = yield* AppConfig
        const { user } = yield* ownerFixture
        // The suite's layers are shared by reference: `Layer.fresh` builds a StoredMedia that reads this limit.
        const oneImage = Layer.succeed(AppConfig, {
          ...config,
          limits: { ...config.limits, storageBytesPerUser: IMAGE.length }
        })

        const result = yield* Effect.gen(function*() {
          return yield* (yield* StoredMedia).copyPost(user.id, TWO_PHOTOS)
        }).pipe(Effect.provide(Layer.fresh(StoredMedia.layer).pipe(Layer.provide(oneImage))))

        assert.deepStrictEqual(result, { copied: 1, limited: true })
      }))
  })

  describe("usageOf", () => {
    it.effect("a post's two photos copied: counted as posts, against the limit", () =>
      Effect.gen(function*() {
        const media = yield* StoredMedia
        const { limits } = yield* AppConfig
        const { user } = yield* ownerFixture
        yield* media.copyPost(user.id, TWO_PHOTOS)

        const usage = yield* media.usageOf(user.id)

        assert.deepStrictEqual(
          [usage.usedBytes, usage.limitBytes, usage.drafts, usage.posts],
          [2 * IMAGE.length, limits.storageBytesPerUser, { count: 0, bytes: 0 }, { count: 2, bytes: 2 * IMAGE.length }]
        )
      }))

    it.effect("another user's copies never count", () =>
      Effect.gen(function*() {
        const media = yield* StoredMedia
        const owner = yield* ownerFixture
        const other = yield* ownerFixture
        yield* media.copyPost(owner.user.id, TWO_PHOTOS)

        assert.strictEqual((yield* media.usageOf(other.user.id)).usedBytes, 0)
      }))
  })

  describe("link", () => {
    it.effect("the owner's image: a link to it", () =>
      Effect.gen(function*() {
        const db = yield* Database
        const media = yield* StoredMedia
        const { user } = yield* ownerFixture
        yield* media.copyPost(user.id, TWO_PHOTOS)
        const [row] = yield* db.select().from(storedMedia).where(eq(storedMedia.userId, user.id as `user_${string}`))

        const link = yield* media.link(user.id, row!.id as MediaId)

        assert.isTrue(new URL(link.url).pathname.endsWith(row!.key))
      }))

    it.effect("another user's image: NotFound", () =>
      Effect.gen(function*() {
        const db = yield* Database
        const media = yield* StoredMedia
        const owner = yield* ownerFixture
        const other = yield* ownerFixture
        yield* media.copyPost(owner.user.id, TWO_PHOTOS)
        const [row] = yield* db.select().from(storedMedia).where(
          eq(storedMedia.userId, owner.user.id as `user_${string}`)
        )

        const error = yield* Effect.flip(media.link(other.user.id, row!.id as MediaId))

        assert.deepStrictEqual(error, new NotFound({ resource: "media", id: row!.id }))
      }))
  })

  describe("own posts from captures", () => {
    it.effect("a verified account's thread captured: every image of its posts copied", () =>
      Effect.gen(function*() {
        const db = yield* Database
        const { user } = yield* ownerFixture
        yield* (yield* Accounts).create(user.id, accountInput(AUTHOR.handle))

        yield* ingest(user.id, [responseRecord("TweetDetail", { viewer: AUTHOR })])
        yield* Effect.forEach(thread, (post) => CopyOwnMedia.execute({ userId: user.id, post }))
        const rows = yield* db.select().from(storedMedia).where(eq(storedMedia.userId, user.id as `user_${string}`))

        assert.strictEqual(rows.length, 6)
      }))
  })
})
