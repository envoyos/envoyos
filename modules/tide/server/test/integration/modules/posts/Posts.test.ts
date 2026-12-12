import { assert, describe, layer } from "@effect/vitest"
import type { UserId, XPostId } from "@envoyos/tide-domain/Ids"
import { and, eq } from "drizzle-orm"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { Posts } from "../../../../src/modules/posts/Posts.ts"
import { postMetrics, posts } from "../../../../src/modules/posts/tables.ts"
import { Database } from "../../../../src/platform/db/Database.ts"
import { plainPost } from "../../../fixtures/Posts.ts"
import { ownerFixture } from "../../../fixtures/Users.ts"
import { TestFeatures } from "../../../utils/TestFeatures.ts"

const [ten, eleven, noon] = [10, 11, 12].map((hour) => DateTime.makeUnsafe(Date.UTC(2026, 11, 9, hour)))
const LONG = plainPost({ text: "a long post, every word of it", displayRange: [0, 29], isLong: true })
const SLIM = plainPost({
  text: "a long post",
  displayRange: [0, 11],
  conversationId: null,
  counts: { ...LONG.counts, likes: 9 }
})

layer(TestFeatures)("Posts", (it) => {
  const stored = Effect.fnUntraced(function*(userId: UserId, id: string) {
    const db = yield* Database
    const [row] = yield* db.select({ post: posts.post, parserVersion: posts.parserVersion }).from(posts)
      .where(and(eq(posts.userId, userId as `user_${string}`), eq(posts.xPostId, id)))
    return row
  })

  describe("save", () => {
    it.effect("a slim copy seen after the full post: the full text and conversation stay, the counts are the copy's", () =>
      Effect.gen(function*() {
        const db = yield* Database
        const { user } = yield* ownerFixture

        yield* (yield* Posts).save(db, user.id, [{ post: LONG, seenAt: ten }])
        yield* (yield* Posts).save(db, user.id, [{ post: SLIM, seenAt: eleven }])
        const row = yield* stored(user.id, "1")

        assert.deepStrictEqual(
          [row?.post.text, row?.post.isLong, row?.post.conversationId, row?.post.counts.likes, row?.parserVersion],
          ["a long post, every word of it", true, "1", 9, 2]
        )
      }))

    it.effect("the full post parsed after a newer slim copy: the full text, the newer counts", () =>
      Effect.gen(function*() {
        const db = yield* Database
        const { user } = yield* ownerFixture

        yield* (yield* Posts).save(db, user.id, [{ post: SLIM, seenAt: eleven }])
        yield* (yield* Posts).save(db, user.id, [{ post: LONG, seenAt: ten }])
        const row = yield* stored(user.id, "1")

        assert.deepStrictEqual([row?.post.text, row?.post.counts.likes], ["a long post, every word of it", 9])
      }))

    it.effect("an analytics page's sighting without quotes: the quotes known before stay, its history too", () =>
      Effect.gen(function*() {
        const db = yield* Database
        const { user } = yield* ownerFixture
        const quoted = plainPost({ counts: { views: 100, likes: 1, replies: 0, reposts: 0, quotes: 4, bookmarks: 0 } })
        const analytics = plainPost({
          counts: { views: 150, likes: 2, replies: 0, reposts: 0, quotes: 0, bookmarks: 0 }
        })

        yield* (yield* Posts).save(db, user.id, [{ post: quoted, seenAt: ten }])
        yield* (yield* Posts).save(db, user.id, [{ post: analytics, seenAt: eleven, unknownCounts: ["quotes"] }])
        const row = yield* stored(user.id, "1")
        const history = yield* db.select({ quotes: postMetrics.quotes }).from(postMetrics)
          .where(eq(postMetrics.userId, user.id as `user_${string}`)).orderBy(postMetrics.capturedAt)

        assert.deepStrictEqual([row?.post.counts.quotes, history.map((point) => point.quotes)], [4, [4, 4]])
      }))

    it.effect("a repost of a post: the original keeps its own counts", () =>
      Effect.gen(function*() {
        const db = yield* Database
        const { user } = yield* ownerFixture
        const original = plainPost({
          counts: { views: 900, likes: 40, replies: 2, reposts: 7, quotes: 1, bookmarks: 3 }
        })
        const repost = plainPost({
          id: "5" as XPostId,
          repostOf: "1" as XPostId,
          counts: { views: null, likes: 0, replies: 0, reposts: 0, quotes: 0, bookmarks: 0 }
        })

        yield* (yield* Posts).save(db, user.id, [{ post: original, seenAt: ten }, { post: repost, seenAt: noon }])

        assert.deepStrictEqual((yield* stored(user.id, "1"))?.post.counts, original.counts)
      }))

    it.effect("the same sightings saved twice: nothing changes", () =>
      Effect.gen(function*() {
        const db = yield* Database
        const { user } = yield* ownerFixture
        const sightings = [{ post: LONG, seenAt: ten }, { post: SLIM, seenAt: eleven }]

        yield* (yield* Posts).save(db, user.id, sightings)
        const once = yield* stored(user.id, "1")
        yield* (yield* Posts).save(db, user.id, sightings)

        assert.deepStrictEqual(yield* stored(user.id, "1"), once)
      }))
  })
})
