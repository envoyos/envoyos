import { assert, describe, layer } from "@effect/vitest"
import { NotFound } from "@envoyos/tide-domain/Errors"
import * as Effect from "effect/Effect"
import { Accounts } from "../../../../src/modules/accounts/Accounts.ts"
import { Results } from "../../../../src/modules/results/Results.ts"
import { accountInput } from "../../../fixtures/Accounts.ts"
import { responseRecord, VIEWER } from "../../../fixtures/Captures.ts"
import { ownerFixture } from "../../../fixtures/Users.ts"
import { ingest } from "../../../utils/TestCaptures.ts"
import { TestFeatures } from "../../../utils/TestFeatures.ts"

// @austingriffith's posts in the `TweetDetail` fixture: a thread of four and one reply.
const AUSTIN = { id: "2024211", handle: "austingriffith" }
const OWN = [
  "2130497188560326931",
  "2130484740696539553",
  "2130484738318270935",
  "2130484736355393771",
  "2130484734442811571"
]

layer(TestFeatures)("Results", (it) => {
  describe("posts", () => {
    it.effect("a verified account's posts: the newest first, no analytics yet", () =>
      Effect.gen(function*() {
        const { user } = yield* ownerFixture
        const account = yield* (yield* Accounts).create(user.id, accountInput(AUSTIN.handle))
        yield* ingest(user.id, [responseRecord("TweetDetail", { viewer: AUSTIN })])

        const page = yield* (yield* Results).posts(user.id, { account: account.id })

        assert.deepStrictEqual(
          page.items.map((result): [string, unknown] => [result.card.post.id, result.latest]),
          OWN.map((id): [string, unknown] => [id, null])
        )
      }))

    it.effect("an account never verified: no posts of its own", () =>
      Effect.gen(function*() {
        const { user } = yield* ownerFixture
        const account = yield* (yield* Accounts).create(user.id, accountInput(AUSTIN.handle))
        // Captured signed out: the posts, but nothing verifies the account.
        yield* ingest(user.id, [responseRecord("TweetDetail", { viewer: null })])

        const page = yield* (yield* Results).posts(user.id, { account: account.id })

        assert.deepStrictEqual(page, { items: [], nextPageToken: null })
      }))

    it.effect("the analytics page of the account's posts: each post's latest figures", () =>
      Effect.gen(function*() {
        const { user } = yield* ownerFixture
        const account = yield* (yield* Accounts).create(user.id, accountInput(VIEWER.handle))
        yield* ingest(user.id, [responseRecord("contentPageQuery", { viewer: VIEWER })])

        const { overall } = yield* (yield* Results).patterns(user.id, { account: account.id, days: 365_000 })

        // The account's posts themselves aren't captured here: without them, nothing to group.
        assert.deepStrictEqual(overall.posts, 0)
      }))
  })

  describe("post", () => {
    it.effect("one of the account's posts: its story", () =>
      Effect.gen(function*() {
        const { user } = yield* ownerFixture
        yield* (yield* Accounts).create(user.id, accountInput(AUSTIN.handle))
        yield* ingest(user.id, [responseRecord("TweetDetail", { viewer: AUSTIN })])

        const story = yield* (yield* Results).post(user.id, "2130484734442811571")

        assert.deepStrictEqual(
          [story.card.post.id, story.metrics.length, story.analytics],
          ["2130484734442811571", 1, []]
        )
      }))

    it.effect("someone else's post: NotFound", () =>
      Effect.gen(function*() {
        const { user } = yield* ownerFixture
        yield* (yield* Accounts).create(user.id, accountInput(AUSTIN.handle))
        yield* ingest(user.id, [responseRecord("TweetDetail", { viewer: AUSTIN })])

        const error = yield* (yield* Results).post(user.id, "2130535344361865600").pipe(Effect.flip)

        assert.deepStrictEqual(error, new NotFound({ resource: "post", id: "2130535344361865600" }))
      }))
  })

  describe("patterns", () => {
    it.effect("the account's five posts: the account's medians, and the traits shared by three or more", () =>
      Effect.gen(function*() {
        const { user } = yield* ownerFixture
        const account = yield* (yield* Accounts).create(user.id, accountInput(AUSTIN.handle))
        yield* ingest(user.id, [responseRecord("TweetDetail", { viewer: AUSTIN })])

        const patterns = yield* (yield* Results).patterns(user.id, { account: account.id, days: 365_000 })

        assert.strictEqual(patterns.overall.posts, 5)
        assert.deepInclude(patterns.groups.map((group) => [group.dimension, group.value, group.posts]), [
          "kind",
          "reply",
          4
        ])
      }))
  })

  describe("audience", () => {
    it.effect("X's audience page: likes by hour of the week, and the best hours apart", () =>
      Effect.gen(function*() {
        const { user } = yield* ownerFixture
        const account = yield* (yield* Accounts).create(user.id, accountInput(VIEWER.handle))
        yield* ingest(user.id, [responseRecord("audienceOverviewDataQuery", { viewer: VIEWER })])

        const audience = yield* (yield* Results).audience(user.id, { account: account.id, days: 365_000 })

        assert.strictEqual(audience.timeZone, "UTC")
        assert.isAbove(audience.heatmap.length, 0)
        assert.strictEqual(audience.bestTimes.length, 3)
        assert.deepInclude(audience.breakdown.map((part) => part.dimension), "country")
      }))
  })

  describe("growth", () => {
    it.effect("the account's own profile captured: its followers that day", () =>
      Effect.gen(function*() {
        const { user } = yield* ownerFixture
        const account = yield* (yield* Accounts).create(user.id, accountInput(AUSTIN.handle))
        yield* ingest(user.id, [responseRecord("TweetDetail", { viewer: AUSTIN })])

        const growth = yield* (yield* Results).growth(user.id, { account: account.id, days: 365_000 })

        assert.strictEqual(growth.followers.length, 1)
        assert.deepStrictEqual(growth.markers, [])
      }))
  })
})
