import { assert, describe, layer } from "@effect/vitest"
import type { CaptureId } from "@envoyos/tide-domain/Ids"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { Accounts } from "../../../../src/modules/accounts/Accounts.ts"
import { Activity } from "../../../../src/modules/activity/Activity.ts"
import { Engagement } from "../../../../src/modules/engagement/Engagement.ts"
import { Directory } from "../../../../src/modules/people/Directory.ts"
import { People } from "../../../../src/modules/people/People.ts"
import { PeopleLists } from "../../../../src/modules/people/PeopleLists.ts"
import { Database } from "../../../../src/platform/db/Database.ts"
import { accountInput } from "../../../fixtures/Accounts.ts"
import { responseRecord, VIEWER } from "../../../fixtures/Captures.ts"
import { ownerFixture } from "../../../fixtures/Users.ts"
import { ingest } from "../../../utils/TestCaptures.ts"
import { TestFeatures } from "../../../utils/TestFeatures.ts"

// The people around @viewer_one in the `HomeTimeline` fixture: three mutuals, two the account follows, three strangers.
const EASTDAKOTA = "23275456"
const EASTDAKOTA_POST = "2130542264661561735"
const DAY = 86_400_000
const CAPTURE = "capture_01m9d3xr80f8dr5gymwqvafe69" as CaptureId

layer(TestFeatures)("PeopleLists", (it) => {
  describe("list", () => {
    it.effect("mutuals: those following each other with the account, the most followed first", () =>
      Effect.gen(function*() {
        const { user } = yield* ownerFixture
        const account = yield* (yield* Accounts).create(user.id, accountInput(VIEWER.handle))
        yield* ingest(user.id, [responseRecord("HomeTimeline", { viewer: VIEWER })])

        const page = yield* (yield* PeopleLists).list(user.id, "mutuals", { account: account.id })

        assert.deepStrictEqual(page.items.map((person) => person.profile.handle), [
          "ValidatorEth",
          "enspiration_eth",
          "vishnuio"
        ])
      }))

    it.effect("notable followers: the follower with over 5000 followers", () =>
      Effect.gen(function*() {
        const { user } = yield* ownerFixture
        const account = yield* (yield* Accounts).create(user.id, accountInput(VIEWER.handle))
        yield* ingest(user.id, [responseRecord("HomeTimeline", { viewer: VIEWER })])

        const page = yield* (yield* PeopleLists).list(user.id, "notableFollowers", { account: account.id })

        assert.deepStrictEqual(page.items.map((person) => [person.profile.handle, person.profile.followers]), [[
          "ValidatorEth",
          14751
        ]])
      }))

    it.effect("someone who liked the account's posts twice this week, never answered: engages, unanswered", () =>
      Effect.gen(function*() {
        const NOW = (yield* DateTime.now).epochMilliseconds
        const { user } = yield* ownerFixture
        const account = yield* (yield* Accounts).create(user.id, accountInput(VIEWER.handle))
        yield* ingest(user.id, [responseRecord("HomeTimeline", { viewer: VIEWER })])
        yield* (yield* Engagement).save(yield* Database, user.id, {
          notifications: [],
          interactions: ["1", "2"].map((xPostId) => ({
            accountId: account.id,
            xUserId: EASTDAKOTA,
            kind: "liked",
            xPostId,
            at: DateTime.makeUnsafe(NOW - DAY)
          }))
        })

        const page = yield* (yield* PeopleLists).list(user.id, "engagesUnanswered", { account: account.id })

        assert.deepStrictEqual(
          page.items.map((person) => [person.profile.handle, person.fromThem, person.fromAccount]),
          [["eastdakota", 2, 0]]
        )
      }))

    it.effect("the account liking one of their posts back: answered, out of the list", () =>
      Effect.gen(function*() {
        const NOW = (yield* DateTime.now).epochMilliseconds
        const { user } = yield* ownerFixture
        const account = yield* (yield* Accounts).create(user.id, accountInput(VIEWER.handle))
        yield* ingest(user.id, [responseRecord("HomeTimeline", { viewer: VIEWER })])
        yield* (yield* Engagement).save(yield* Database, user.id, {
          notifications: [],
          interactions: ["1", "2"].map((xPostId) => ({
            accountId: account.id,
            xUserId: EASTDAKOTA,
            kind: "liked",
            xPostId,
            at: DateTime.makeUnsafe(NOW - DAY)
          }))
        })
        yield* (yield* Activity).save(yield* Database, user.id, {
          clicks: [],
          views: [],
          watches: [],
          searches: [],
          sessions: [],
          actions: [{
            accountId: account.id,
            captureId: CAPTURE,
            record: 0,
            kind: "like",
            xPostId: EASTDAKOTA_POST,
            xUserId: null,
            text: null,
            madePostId: null,
            at: DateTime.makeUnsafe(NOW - DAY / 2)
          }]
        })

        const page = yield* (yield* PeopleLists).list(user.id, "engagesUnanswered", { account: account.id })

        assert.deepStrictEqual(page.items, [])
      }))

    it.effect("someone who followed the account two days ago: a new follower", () =>
      Effect.gen(function*() {
        const NOW = (yield* DateTime.now).epochMilliseconds
        const { user } = yield* ownerFixture
        const account = yield* (yield* Accounts).create(user.id, accountInput(VIEWER.handle))
        // Signed out: the people, and no standing that would be newer than the sightings below.
        yield* ingest(user.id, [responseRecord("HomeTimeline", { viewer: null })])
        const seen = (followedBy: boolean, at: number) => ({
          accountId: account.id,
          xUserId: EASTDAKOTA,
          relationship: { following: false, followedBy },
          seenAt: DateTime.makeUnsafe(at)
        })
        yield* (yield* People).relate(yield* Database, user.id, [seen(false, NOW - 3 * DAY), seen(true, NOW - 2 * DAY)])

        const page = yield* (yield* PeopleLists).list(user.id, "newFollowers", { account: account.id })

        assert.deepStrictEqual(page.items.map((person) => person.profile.handle), ["eastdakota"])
      }))

    it.effect("another user's account: NotFound", () =>
      Effect.gen(function*() {
        const owner = yield* ownerFixture
        const other = yield* ownerFixture
        const account = yield* (yield* Accounts).create(owner.user.id, accountInput(VIEWER.handle))

        const error = yield* (yield* PeopleLists).list(other.user.id, "mutuals", { account: account.id }).pipe(
          Effect.flip
        )

        assert.strictEqual(error._tag, "NotFound")
      }))
  })
})

layer(TestFeatures)("Directory", (it) => {
  describe("get", () => {
    it.effect("a mutual with many followers: their profile, standing and lists for the account", () =>
      Effect.gen(function*() {
        const { user } = yield* ownerFixture
        const account = yield* (yield* Accounts).create(user.id, accountInput(VIEWER.handle))
        yield* ingest(user.id, [responseRecord("HomeTimeline", { viewer: VIEWER })])

        const person = yield* (yield* Directory).get(user.id, "validatoreth")

        assert.deepStrictEqual(
          {
            handle: person.profile.handle,
            history: person.history.map((point) => point.followers),
            relations: person.relations.map((
              relation
            ) => [relation.accountId, relation.follows, relation.followedBy, relation.lists]),
            standing: person.standing
          },
          {
            handle: "ValidatorEth",
            history: [14751],
            relations: [[account.id, true, true, ["mutuals", "notableFollowers"]]],
            standing: { circle: null, reply: null }
          }
        )
      }))

    it.effect("a handle the captures never showed: NotFound", () =>
      Effect.gen(function*() {
        const { user } = yield* ownerFixture

        const error = yield* (yield* Directory).get(user.id, "nobody_here").pipe(Effect.flip)

        assert.deepStrictEqual(error._tag, "NotFound")
      }))
  })

  describe("history", () => {
    it.effect("their likes and the account's like back: both ways, newest first", () =>
      Effect.gen(function*() {
        const NOW = (yield* DateTime.now).epochMilliseconds
        const { user } = yield* ownerFixture
        const account = yield* (yield* Accounts).create(user.id, accountInput(VIEWER.handle))
        yield* ingest(user.id, [responseRecord("HomeTimeline", { viewer: VIEWER })])
        yield* (yield* Engagement).save(yield* Database, user.id, {
          notifications: [],
          interactions: [{
            accountId: account.id,
            xUserId: EASTDAKOTA,
            kind: "liked",
            xPostId: "1",
            at: DateTime.makeUnsafe(NOW - DAY)
          }]
        })
        yield* (yield* Activity).save(yield* Database, user.id, {
          clicks: [],
          views: [],
          watches: [],
          searches: [],
          sessions: [],
          actions: [{
            accountId: account.id,
            captureId: CAPTURE,
            record: 0,
            kind: "reply",
            xPostId: EASTDAKOTA_POST,
            xUserId: null,
            text: "Agreed",
            madePostId: null,
            at: DateTime.makeUnsafe(NOW - DAY / 2)
          }]
        })

        const page = yield* (yield* Directory).history(user.id, "eastdakota", { account: account.id })

        assert.deepStrictEqual(
          page.items.map((item) => [item.direction, item.kind, item.post?.post.id ?? null, item.text]),
          [["fromAccount", "reply", EASTDAKOTA_POST, "Agreed"], ["fromThem", "liked", null, null]]
        )
      }))
  })

  describe("search", () => {
    it.effect("a name, in part: the people whose name or handle holds it", () =>
      Effect.gen(function*() {
        const { user } = yield* ownerFixture
        yield* ingest(user.id, [responseRecord("HomeTimeline")])

        const found = yield* (yield* Directory).search(user.id, { q: "dakota" })

        assert.deepStrictEqual(found.items.map((person) => person.handle), ["eastdakota"])
      }))
  })
})
