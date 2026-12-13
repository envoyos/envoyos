import { assert, describe, layer } from "@effect/vitest"
import { NotFound } from "@envoyos/tide-domain/Errors"
import { XPostId } from "@envoyos/tide-domain/Ids"
import * as Effect from "effect/Effect"
import { Accounts } from "../../../../src/modules/accounts/Accounts.ts"
import { AskSubjects } from "../../../../src/modules/ask/AskSubjects.ts"
import { Library } from "../../../../src/modules/library/Library.ts"
import { Memory } from "../../../../src/modules/memory/Memory.ts"
import { accountInput } from "../../../fixtures/Accounts.ts"
import { responseRecord, VIEWER, xResponse } from "../../../fixtures/Captures.ts"
import { postFact } from "../../../fixtures/Memory.ts"
import { ownerFixture } from "../../../fixtures/Users.ts"
import { ingest } from "../../../utils/TestCaptures.ts"
import { TestFeatures } from "../../../utils/TestFeatures.ts"

// @austingriffith's thread in the `TweetDetail` fixture, and the photo post in `HomeTimeline`.
const AUSTIN = { id: "2024211", handle: "austingriffith" }
const THREAD = "2130484734442811571"
const PHOTO = XPostId.make("2130205132935885028")
const TEN = Date.UTC(2026, 11, 9, 10)
// The one post in the `Bookmarks` fixture.
const BOOKMARKED = XPostId.make("2100932764933697800")
const OWNER = { kind: "owner" } as const

layer(TestFeatures)("Library", (it) => {
  describe("search", () => {
    it.effect("words: the posts holding them", () =>
      Effect.gen(function*() {
        const { user } = yield* ownerFixture
        yield* ingest(user.id, [responseRecord("HomeTimeline")])

        const page = yield* (yield* Library).search(user.id, { q: "Ethereum" })

        assert.deepStrictEqual(page.items.map((card) => card.post.id).sort(), [
          "2130015447437221971",
          "2130039728321732963"
        ])
      }))

    it.effect("an author's handle, with @ and in another case: their posts", () =>
      Effect.gen(function*() {
        const { user } = yield* ownerFixture
        yield* ingest(user.id, [responseRecord("HomeTimeline")])

        const page = yield* (yield* Library).search(user.id, { author: "@BINJI_X" })

        assert.deepStrictEqual(page.items.map((card) => card.post.id), ["2130015447437221971"])
      }))

    it.effect("posts with media: the one with a photo", () =>
      Effect.gen(function*() {
        const { user } = yield* ownerFixture
        yield* ingest(user.id, [responseRecord("HomeTimeline")])

        const page = yield* (yield* Library).search(user.id, { media: "any" })

        assert.deepStrictEqual(page.items.map((card) => card.post.id), [PHOTO])
      }))

    it.effect("at least 100 likes: the post with 805", () =>
      Effect.gen(function*() {
        const { user } = yield* ownerFixture
        yield* ingest(user.id, [responseRecord("HomeTimeline")])

        const page = yield* (yield* Library).search(user.id, { minLikes: 100 })

        assert.deepStrictEqual(page.items.map((card) => [card.post.id, card.post.counts.likes]), [[
          "2130015447437221971",
          805
        ]])
      }))

    it.effect("served on For You to an account: only those posts", () =>
      Effect.gen(function*() {
        const { user } = yield* ownerFixture
        const account = yield* (yield* Accounts).create(user.id, accountInput(VIEWER.handle))
        yield* ingest(user.id, [responseRecord("HomeTimeline", { viewer: VIEWER })])

        const page = yield* (yield* Library).search(user.id, { account: account.id, surface: "forYou" })

        assert.deepStrictEqual(page.items.map((card) => card.post.id).sort(), [
          "2130039728321732963",
          "2130205132935885028",
          "2130386565927223370",
          "2130431155363107112",
          "2130550184476344548"
        ])
      }))

    it.effect("no words, three a page: the newest first, the next page after them", () =>
      Effect.gen(function*() {
        const library = yield* Library
        const { user } = yield* ownerFixture
        yield* ingest(user.id, [responseRecord("HomeTimeline")])

        const first = yield* library.search(user.id, { pageSize: 3 })
        const second = yield* library.search(user.id, { pageSize: 3, pageToken: first.nextPageToken! })
        const times = [...first.items, ...second.items].map((card) => card.post.createdAt.epochMilliseconds)

        assert.deepStrictEqual(times, [...times].sort((a, b) => b - a))
        assert.strictEqual(new Set([...first.items, ...second.items].map((card) => card.post.id)).size, 6)
      }))

    it.effect("another user's posts: never found", () =>
      Effect.gen(function*() {
        const owner = yield* ownerFixture
        const other = yield* ownerFixture
        yield* ingest(owner.user.id, [responseRecord("HomeTimeline")])

        const page = yield* (yield* Library).search(other.user.id, { q: "Ethereum" })

        assert.deepStrictEqual(page.items, [])
      }))
  })

  describe("get", () => {
    it.effect("a post served on For You: its card, counts, sighting and state", () =>
      Effect.gen(function*() {
        const { user } = yield* ownerFixture
        const account = yield* (yield* Accounts).create(user.id, accountInput(VIEWER.handle))
        yield* ingest(user.id, [responseRecord("HomeTimeline", { viewer: VIEWER, capturedAt: TEN })])

        const detail = yield* (yield* Library).get(user.id, PHOTO)

        assert.deepStrictEqual(
          {
            author: detail.card.author?.handle,
            likes: detail.metrics.map((point) => point.likes),
            sightings: detail.sightings.map((sighting) => [sighting.accountId, sighting.surface, sighting.position]),
            states: detail.states.map((state) => state.accountId),
            growth: detail.growth
          },
          {
            author: "vishnuio",
            likes: [33],
            sightings: [[account.id, "forYou", 5]],
            states: [account.id],
            growth: null
          }
        )
      }))

    it.effect("seen again an hour later with more likes: growth per hour", () =>
      Effect.gen(function*() {
        const { user } = yield* ownerFixture
        const home = xResponse("HomeTimeline")
        yield* ingest(user.id, [responseRecord("HomeTimeline", { capturedAt: TEN })])
        yield* ingest(user.id, [responseRecord("HomeTimeline", {
          body: home.replace(`"favorite_count": 33`, `"favorite_count": 43`),
          capturedAt: TEN + 3_600_000
        })])

        const detail = yield* (yield* Library).get(user.id, PHOTO)

        assert.deepStrictEqual(detail.growth, { hours: 1, viewsPerHour: 0, engagementsPerHour: 10 })
      }))

    it.effect("a post the user's captures never held: NotFound", () =>
      Effect.gen(function*() {
        const { user } = yield* ownerFixture

        const error = yield* (yield* Library).get(user.id, "1").pipe(Effect.flip)

        assert.deepStrictEqual(error, new NotFound({ resource: "post", id: "1" }))
      }))
  })

  describe("thread", () => {
    it.effect("a reply in a thread: the whole conversation, its people, the user's account in it", () =>
      Effect.gen(function*() {
        const { user } = yield* ownerFixture
        const account = yield* (yield* Accounts).create(user.id, accountInput(AUSTIN.handle))
        yield* ingest(user.id, [responseRecord("TweetDetail", { viewer: AUSTIN })])

        const thread = yield* (yield* Library).thread(user.id, "2130535344361865600")

        assert.deepStrictEqual(
          {
            conversationId: thread.conversationId,
            first: thread.posts[0]?.post.id,
            posts: thread.posts.length,
            accounts: thread.accounts
          },
          { conversationId: THREAD, first: THREAD, posts: 7, accounts: [account.id] }
        )
        const reply = thread.posts.find((card) => card.post.replyTo !== null)!
        const reading = yield* (yield* AskSubjects).read(user.id, { _tag: "Post", postId: reply.post.id })
        assert.equal(reading._tag, "Read")
        if (reading._tag === "Read") {
          assert.include(reading.text, `id="${reply.post.id}" role="subject"`)
          assert.include(reading.text, `id="${reply.post.replyTo!.postId}" role="direct parent"`)
        }
        assert.includeMembers(thread.participants.map((person) => person.handle), ["austingriffith", "DCinvestor"])
      }))
  })

  describe("saved", () => {
    it.effect("lists bookmarked posts and posts with memory as saved", () =>
      Effect.gen(function*() {
        const { user } = yield* ownerFixture
        const account = yield* (yield* Accounts).create(user.id, accountInput(VIEWER.handle))
        yield* ingest(user.id, [
          responseRecord("HomeTimeline", { viewer: VIEWER }),
          responseRecord("Bookmarks", { viewer: VIEWER })
        ])
        yield* (yield* Memory).write(user.id, OWNER, postFact(PHOTO))

        const saved = yield* (yield* Library).saved(user.id, {})

        // The bookmark was captured on 9 December, the memory written at the test clock's start: bookmark first.
        assert.deepStrictEqual(saved.items.map((post) => [post.card.post.id, post.bookmarkedBy, post.remembered]), [
          [BOOKMARKED, [account.id], 0],
          [PHOTO, [], 1]
        ])
      }))

    it.effect("another user's post memory never makes a post saved", () =>
      Effect.gen(function*() {
        const owner = yield* ownerFixture
        const other = yield* ownerFixture
        yield* ingest(owner.user.id, [responseRecord("HomeTimeline")])
        yield* ingest(other.user.id, [responseRecord("HomeTimeline")])
        yield* (yield* Memory).write(owner.user.id, OWNER, postFact(PHOTO))

        const saved = yield* (yield* Library).saved(other.user.id, {})

        assert.deepStrictEqual(saved.items, [])
      }))
  })

  describe("feed", () => {
    it.effect("For You as served: each post at its place, the latest served first", () =>
      Effect.gen(function*() {
        const { user } = yield* ownerFixture
        const account = yield* (yield* Accounts).create(user.id, accountInput(VIEWER.handle))
        yield* ingest(user.id, [responseRecord("HomeTimeline", { viewer: VIEWER })])

        const page = yield* (yield* Library).feed(user.id, { account: account.id, surface: "forYou" })

        assert.deepStrictEqual(page.items.map((entry) => entry.position).sort(), [1, 2, 3, 4, 5])
        assert.isTrue(page.items.every((entry) => entry.surface === "forYou" && !entry.promoted))
      }))
  })

  describe("trending", () => {
    it.effect("a post gaining views and likes between two captures: the fastest growing", () =>
      Effect.gen(function*() {
        const { user } = yield* ownerFixture
        const account = yield* (yield* Accounts).create(user.id, accountInput(VIEWER.handle))
        const home = xResponse("HomeTimeline")
        yield* ingest(user.id, [responseRecord("HomeTimeline", { viewer: VIEWER, capturedAt: TEN })])
        yield* ingest(user.id, [responseRecord("HomeTimeline", {
          body: home.replace(`"favorite_count": 33`, `"favorite_count": 133`).replace(
            `"count": "595"`,
            `"count": "995"`
          ),
          capturedAt: TEN + 2 * 3_600_000
        })])

        const trending = yield* (yield* Library).trending(user.id, { account: account.id, days: 365_000 })

        assert.deepStrictEqual(
          trending.map((post) => [post.card.post.id, post.growth]),
          [[PHOTO, { hours: 2, viewsPerHour: 200, engagementsPerHour: 50 }]]
        )
      }))
  })
})
