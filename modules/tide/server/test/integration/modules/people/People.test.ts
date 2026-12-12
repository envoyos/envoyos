import { assert, describe, layer } from "@effect/vitest"
import { and, eq } from "drizzle-orm"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { Accounts } from "../../../../src/modules/accounts/Accounts.ts"
import { People } from "../../../../src/modules/people/People.ts"
import {
  people,
  peopleSnapshots,
  recommendations,
  relationshipChanges,
  relationships
} from "../../../../src/modules/people/tables.ts"
import { Database } from "../../../../src/platform/db/Database.ts"
import { accountInput } from "../../../fixtures/Accounts.ts"
import { responseRecord, VIEWER, xResponse } from "../../../fixtures/Captures.ts"
import { fullPerson } from "../../../fixtures/People.ts"
import { ownerFixture } from "../../../fixtures/Users.ts"
import { ingest } from "../../../utils/TestCaptures.ts"
import { TestFeatures } from "../../../utils/TestFeatures.ts"

// The person the account follows and unfollows in the fixtures, and one of its followers in `friends/following/list`.
const FOLLOWED = "1518667546370756609"
const FOLLOWER = "2024541987765178368"
const [ten, eleven, noon] = [10, 11, 12].map((hour) => Date.UTC(2026, 11, 9, hour))

layer(TestFeatures)("People", (it) => {
  describe("save", () => {
    it.effect("a slim copy (no counts or bio) after the full profile: the counts and bio stay, the newer name wins", () =>
      Effect.gen(function*() {
        const db = yield* Database
        const { user } = yield* ownerFixture
        const full = fullPerson()
        const slim = fullPerson({ name: "Someone new", bio: null, followers: 0, following: 0, posts: 0 })

        yield* (yield* People).save(db, user.id, [{ user: full, seenAt: DateTime.makeUnsafe(ten) }])
        yield* (yield* People).save(db, user.id, [{
          user: slim,
          seenAt: DateTime.makeUnsafe(eleven),
          unknown: ["bio", "followers", "following", "posts"]
        }])
        const [row] = yield* db.select().from(people)
          .where(and(eq(people.userId, user.id as `user_${string}`), eq(people.xUserId, "7")))

        assert.deepStrictEqual(
          [row?.profile.name, row?.profile.bio, row?.profile.followers, row?.profile.posts],
          ["Someone new", "Builds things", 500, 900]
        )
      }))
  })

  describe("snapshots", () => {
    it.effect("first seen without counts, then with them: one snapshot, with the counts", () =>
      Effect.gen(function*() {
        const db = yield* Database
        const { user } = yield* ownerFixture
        const slim = fullPerson({ bio: null, followers: 0, following: 0, posts: 0 })

        yield* (yield* People).save(db, user.id, [{
          user: slim,
          seenAt: DateTime.makeUnsafe(ten),
          unknown: ["bio", "followers", "following", "posts"]
        }])
        yield* (yield* People).save(db, user.id, [{ user: fullPerson(), seenAt: DateTime.makeUnsafe(eleven) }])
        const rows = yield* db.select().from(peopleSnapshots)
          .where(and(eq(peopleSnapshots.userId, user.id as `user_${string}`), eq(peopleSnapshots.xUserId, "7")))

        assert.deepStrictEqual(
          rows.map((row) => [row.capturedAt.epochMilliseconds, row.followers, row.following, row.posts]),
          [[eleven, 500, 120, 900]]
        )
      }))
  })

  describe("relationships from captures", () => {
    it.effect("a follow uploaded after the unfollow that came later: the same history as in order", () =>
      Effect.gen(function*() {
        const db = yield* Database
        const { user } = yield* ownerFixture
        yield* (yield* Accounts).create(user.id, accountInput(VIEWER.handle))
        const owner = user.id as `user_${string}`

        yield* ingest(user.id, [responseRecord("/1.1/friendships/destroy.json", { capturedAt: eleven })])
        yield* ingest(user.id, [responseRecord("/1.1/friendships/create.json", { viewer: VIEWER, capturedAt: ten })])
        const [now] = yield* db.select().from(relationships)
          .where(and(eq(relationships.userId, owner), eq(relationships.xUserId, FOLLOWED)))
        const changes = yield* db.select().from(relationshipChanges).where(eq(relationshipChanges.userId, owner))

        assert.deepStrictEqual([
          now?.following,
          changes.map((row) => [row.xUserId, row.change, row.at.epochMilliseconds])
        ], [
          false,
          [[FOLLOWED, "unfollowed", eleven]]
        ])
      }))

    it.effect("an unfollow after a follow: no longer following, and when that changed", () =>
      Effect.gen(function*() {
        const db = yield* Database
        const { user } = yield* ownerFixture
        yield* (yield* Accounts).create(user.id, accountInput(VIEWER.handle))
        const owner = user.id as `user_${string}`

        yield* ingest(user.id, [responseRecord("/1.1/friendships/create.json", { viewer: VIEWER, capturedAt: ten })])
        yield* ingest(user.id, [responseRecord("/1.1/friendships/destroy.json", { capturedAt: eleven })])
        const [now] = yield* db.select().from(relationships)
          .where(and(eq(relationships.userId, owner), eq(relationships.xUserId, FOLLOWED)))
        const changes = yield* db.select().from(relationshipChanges).where(eq(relationshipChanges.userId, owner))

        assert.deepStrictEqual([
          now?.following,
          changes.map((row) => [row.xUserId, row.change, row.at.epochMilliseconds])
        ], [
          false,
          [[FOLLOWED, "unfollowed", eleven]]
        ])
      }))

    it.effect("a follower seen no longer following: an unfollow by them", () =>
      Effect.gen(function*() {
        const db = yield* Database
        const { user } = yield* ownerFixture
        yield* (yield* Accounts).create(user.id, accountInput(VIEWER.handle))
        const list = xResponse("/1.1/friends/following/list.json")

        yield* ingest(user.id, [
          responseRecord("/1.1/friends/following/list.json", { viewer: VIEWER, capturedAt: ten })
        ])
        yield* ingest(user.id, [responseRecord("/1.1/friends/following/list.json", {
          body: list.replaceAll(`"followed_by": true`, `"followed_by": false`),
          capturedAt: noon
        })])
        const changes = yield* db.select().from(relationshipChanges)
          .where(eq(relationshipChanges.userId, user.id as `user_${string}`)).orderBy(relationshipChanges.xUserId)

        assert.deepStrictEqual(changes.map((row) => [row.xUserId, row.change, row.at.epochMilliseconds]), [
          ["1977005436953088000", "unfollowedBy", noon],
          [FOLLOWER, "unfollowedBy", noon]
        ])
      }))

    it.effect("the same relationships seen again: no change", () =>
      Effect.gen(function*() {
        const db = yield* Database
        const { user } = yield* ownerFixture
        yield* (yield* Accounts).create(user.id, accountInput(VIEWER.handle))

        yield* ingest(user.id, [
          responseRecord("/1.1/friends/following/list.json", { viewer: VIEWER, capturedAt: ten })
        ])
        yield* ingest(user.id, [responseRecord("/1.1/friends/following/list.json", { capturedAt: noon })])
        const changes = yield* db.select().from(relationshipChanges)
          .where(eq(relationshipChanges.userId, user.id as `user_${string}`))

        assert.deepStrictEqual(changes, [])
      }))
  })

  describe("recommendations from captures", () => {
    it.effect("\"Who to follow\": each person recommended", () =>
      Effect.gen(function*() {
        const db = yield* Database
        const { user } = yield* ownerFixture
        yield* (yield* Accounts).create(user.id, accountInput(VIEWER.handle))

        yield* ingest(user.id, [responseRecord("SidebarUserRecommendations", { viewer: VIEWER })])
        const recommended = yield* db.select().from(recommendations)
          .where(eq(recommendations.userId, user.id as `user_${string}`))

        assert.strictEqual(recommended.length, 3)
      }))
  })

  describe("\"About this account\" from captures", () => {
    it.effect("@namera_ai's: kept with them", () =>
      Effect.gen(function*() {
        const db = yield* Database
        const { user } = yield* ownerFixture

        yield* ingest(user.id, [responseRecord("FollowersYouKnow"), responseRecord("AboutAccountQuery")])
        const [person] = yield* db.select().from(people).where(and(
          eq(people.userId, user.id as `user_${string}`),
          eq(people.xUserId, "2033236859179159552")
        ))

        assert.deepStrictEqual(person?.about, {
          basedIn: "France",
          source: "Serbia App Store",
          handleChanges: 1,
          lastHandleChange: DateTime.makeUnsafe("2026-03-15T17:40:41.305Z"),
          verifiedSince: DateTime.makeUnsafe("2026-04-09T16:51:38.039Z")
        })
      }))
  })
})
