import { assert, describe, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import { AccountOverviews } from "../../../../src/modules/accounts/AccountOverviews.ts"
import { Accounts } from "../../../../src/modules/accounts/Accounts.ts"
import { Feeds } from "../../../../src/modules/feeds/Feeds.ts"
import { Memory } from "../../../../src/modules/memory/Memory.ts"
import { accountInput } from "../../../fixtures/Accounts.ts"
import { responseRecord, VIEWER } from "../../../fixtures/Captures.ts"
import { pillarsEntry } from "../../../fixtures/Memory.ts"
import { ownerFixture } from "../../../fixtures/Users.ts"
import { ingest } from "../../../utils/TestCaptures.ts"
import { TestFeatures } from "../../../utils/TestFeatures.ts"

const AUSTIN = { id: "2024211", handle: "austingriffith" }
const ALL_TIME = 365_000
const OWNER = { kind: "owner" } as const

layer(TestFeatures)("Feeds", (it) => {
  describe("mix", () => {
    it.effect("For You's five posts: two from people the account follows, three recommended, the pushed accounts", () =>
      Effect.gen(function*() {
        const { user } = yield* ownerFixture
        const account = yield* (yield* Accounts).create(user.id, accountInput(VIEWER.handle))
        yield* (yield* Memory).write(user.id, OWNER, pillarsEntry(account.id, ["Effect", "TypeScript"]))
        yield* ingest(user.id, [responseRecord("HomeTimeline", { viewer: VIEWER })])

        const mix = yield* (yield* Feeds).mix(user.id, { account: account.id, days: ALL_TIME })

        assert.deepStrictEqual(
          {
            posts: mix.posts,
            followed: mix.followed,
            recommended: mix.recommended,
            promoted: mix.promoted,
            topics: mix.topics,
            pushed: mix.pushed.map((pushed) => [pushed.person.handle, pushed.posts])
          },
          {
            posts: 5,
            followed: 4,
            recommended: 1,
            promoted: 0,
            topics: [{ topic: "Effect", posts: 0 }, { topic: "TypeScript", posts: 0 }],
            pushed: [["zamdoteth", 1]]
          }
        )
      }))
  })

  describe("trends", () => {
    it.effect("the sidebar's trends: each once, at its best place", () =>
      Effect.gen(function*() {
        const { user } = yield* ownerFixture
        const account = yield* (yield* Accounts).create(user.id, accountInput(VIEWER.handle))
        yield* ingest(user.id, [responseRecord("ExploreSidebar", { viewer: VIEWER })])

        const trends = yield* (yield* Feeds).trends(user.id, { account: account.id, days: ALL_TIME })

        assert.deepStrictEqual(trends.map((trend) => [trend.name, trend.bestPosition, trend.times, trend.promoted]), [
          ["XEV9eSTILUXE", 1, 1, true],
          ["#CycloneKaani", 2, 1, false],
          ["Cameron Green", 3, 1, false]
        ])
      }))
  })

  describe("recommendations", () => {
    it.effect("\"Who to follow\": each person recommended, not followed", () =>
      Effect.gen(function*() {
        const { user } = yield* ownerFixture
        const account = yield* (yield* Accounts).create(user.id, accountInput(VIEWER.handle))
        yield* ingest(user.id, [responseRecord("SidebarUserRecommendations", { viewer: VIEWER })])

        const people = yield* (yield* Feeds).recommendations(user.id, { account: account.id, days: ALL_TIME })

        assert.deepStrictEqual(people.map((person) => [person.times, person.follows]), [
          [1, false],
          [1, false],
          [1, false]
        ])
      }))
  })

  describe("niche", () => {
    it.effect("the account's one original, not on its pillars: scattered", () =>
      Effect.gen(function*() {
        const { user } = yield* ownerFixture
        const account = yield* (yield* Accounts).create(user.id, accountInput(AUSTIN.handle))
        yield* (yield* Memory).write(user.id, OWNER, pillarsEntry(account.id, ["Effect", "TypeScript"]))
        yield* ingest(user.id, [responseRecord("TweetDetail", { viewer: AUSTIN })])

        const niche = yield* (yield* Feeds).niche(user.id, account.id)

        assert.deepStrictEqual(
          [
            niche.pillars,
            niche.posts,
            niche.onTopic,
            niche.share,
            niche.level,
            niche.latest.map((post) => post.card.post.id)
          ],
          [["Effect", "TypeScript"], 1, 0, 0, "scattered", ["2130484734442811571"]]
        )
      }))

    it.effect("a pillar its post is about: on topic", () =>
      Effect.gen(function*() {
        const { user } = yield* ownerFixture
        const account = yield* (yield* Accounts).create(user.id, accountInput(AUSTIN.handle))
        yield* (yield* Memory).write(user.id, OWNER, pillarsEntry(account.id, ["hashing"]))
        yield* ingest(user.id, [responseRecord("TweetDetail", { viewer: AUSTIN })])

        const niche = yield* (yield* Feeds).niche(user.id, account.id)

        assert.deepStrictEqual([niche.posts, niche.onTopic, niche.level], [1, 1, "pure"])
      }))
  })
})

layer(TestFeatures)("AccountOverviews", (it) => {
  describe("list", () => {
    it.effect("an account never captured: no followers, no capture, no analytics", () =>
      Effect.gen(function*() {
        const { user } = yield* ownerFixture
        const account = yield* (yield* Accounts).create(user.id, accountInput(VIEWER.handle))

        const [overview] = yield* (yield* AccountOverviews).list(user.id)

        assert.deepStrictEqual(
          [
            overview?.account.id,
            overview?.followers,
            overview?.followersWeekAgo,
            overview?.lastCaptureAt,
            overview?.analyticsAt
          ],
          [account.id, null, null, null, null]
        )
      }))

    it.effect("an account seen on its own thread: its followers and the capture's time", () =>
      Effect.gen(function*() {
        const { user } = yield* ownerFixture
        yield* (yield* Accounts).create(user.id, accountInput(AUSTIN.handle))
        yield* ingest(user.id, [
          responseRecord("TweetDetail", { viewer: AUSTIN, capturedAt: Date.UTC(2026, 11, 9, 10) })
        ])

        const [overview] = yield* (yield* AccountOverviews).list(user.id)

        assert.isNumber(overview?.followers)
        assert.strictEqual(overview?.lastCaptureAt?.epochMilliseconds, Date.UTC(2026, 11, 9, 10))
      }))
  })
})
