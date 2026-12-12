import { assert, describe, layer } from "@effect/vitest"
import { and, eq, like } from "drizzle-orm"
import * as Effect from "effect/Effect"
import { Accounts } from "../../../../src/modules/accounts/Accounts.ts"
import { interactions, xNotifications } from "../../../../src/modules/engagement/tables.ts"
import { Database } from "../../../../src/platform/db/Database.ts"
import { accountInput } from "../../../fixtures/Accounts.ts"
import { responseRecord, VIEWER, xResponse } from "../../../fixtures/Captures.ts"
import { ownerFixture } from "../../../fixtures/Users.ts"
import { ingest } from "../../../utils/TestCaptures.ts"
import { TestFeatures } from "../../../utils/TestFeatures.ts"

layer(TestFeatures)("Engagement", (it) => {
  describe("notifications seen twice", () => {
    it.effect("an earlier sighting parsed after a newer one: the newer wording stays", () =>
      Effect.gen(function*() {
        const db = yield* Database
        const { user } = yield* ownerFixture
        yield* (yield* Accounts).create(user.id, accountInput(VIEWER.handle))
        const newer = xResponse("NotificationsTimeline").replace(
          "happysingh.eth and gungroyp liked your repost",
          "happysingh.eth, gungroyp and 3 others liked your repost"
        )

        yield* ingest(user.id, [
          responseRecord("NotificationsTimeline", { body: newer, capturedAt: Date.UTC(2026, 11, 9, 12) })
        ])
        yield* ingest(user.id, [responseRecord("NotificationsTimeline", { capturedAt: Date.UTC(2026, 11, 9, 10) })])
        const rows = yield* db.select({ message: xNotifications.message }).from(xNotifications).where(and(
          eq(xNotifications.userId, user.id as `user_${string}`),
          like(xNotifications.message, "happysingh.eth%")
        ))

        assert.deepStrictEqual(rows, [{ message: "happysingh.eth, gungroyp and 3 others liked your repost" }])
      }))
  })
  describe("from captures", () => {
    it.effect("notifications of likes: who liked which post", () =>
      Effect.gen(function*() {
        const db = yield* Database
        const { user } = yield* ownerFixture
        yield* (yield* Accounts).create(user.id, accountInput(VIEWER.handle))

        yield* ingest(user.id, [responseRecord("NotificationsTimeline", { viewer: VIEWER })])
        const liked = yield* db.select().from(interactions).where(eq(interactions.userId, user.id as `user_${string}`))
          .orderBy(interactions.xUserId)

        assert.deepStrictEqual(
          liked.map((row) => [row.xUserId, row.kind, row.xPostId, row.at.epochMilliseconds]),
          [
            ["1561924896766443520", "liked", "2129918212540129564", Date.parse("2026-12-07T17:24:32.267Z")],
            ["1720696217817284608", "liked", "2129918212540129564", Date.parse("2026-12-07T17:24:32.267Z")]
          ]
        )
      }))

    it.effect("the same notifications in a later capture: kept once", () =>
      Effect.gen(function*() {
        const db = yield* Database
        const { user } = yield* ownerFixture
        yield* (yield* Accounts).create(user.id, accountInput(VIEWER.handle))
        const owner = user.id as `user_${string}`

        yield* ingest(user.id, [responseRecord("NotificationsTimeline", { capturedAt: Date.UTC(2026, 11, 9, 10) })])
        yield* ingest(user.id, [responseRecord("NotificationsTimeline", { capturedAt: Date.UTC(2026, 11, 9, 11) })])
        const notifications = yield* db.select().from(xNotifications).where(eq(xNotifications.userId, owner))
        const people = yield* db.select().from(interactions).where(eq(interactions.userId, owner))

        assert.deepStrictEqual([notifications.length, people.length], [4, 2])
      }))
  })
})
