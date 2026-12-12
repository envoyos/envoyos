import { assert, describe, layer } from "@effect/vitest"
import { count, eq } from "drizzle-orm"
import * as Effect from "effect/Effect"
import { Accounts } from "../../../../src/modules/accounts/Accounts.ts"
import {
  actions,
  browsingSessions,
  clicks,
  searches,
  videoWatches,
  views
} from "../../../../src/modules/activity/tables.ts"
import { CaptureParsing } from "../../../../src/modules/capture/CaptureParsing.ts"
import { Database } from "../../../../src/platform/db/Database.ts"
import { accountInput } from "../../../fixtures/Accounts.ts"
import { browsingRecords, responseRecord, VIEWER } from "../../../fixtures/Captures.ts"
import { ownerFixture } from "../../../fixtures/Users.ts"
import { ingest } from "../../../utils/TestCaptures.ts"
import { TestFeatures } from "../../../utils/TestFeatures.ts"

layer(TestFeatures)("Activity", (it) => {
  describe("from captures", () => {
    it.effect("a reply, a search, posts read, clicks and videos played: each kept for the account", () =>
      Effect.gen(function*() {
        const db = yield* Database
        const { user } = yield* ownerFixture
        yield* (yield* Accounts).create(user.id, accountInput(VIEWER.handle))
        const owner = user.id as `user_${string}`
        const total = (table: typeof actions | typeof clicks | typeof views | typeof videoWatches | typeof searches) =>
          db.select({ n: count() }).from(table).where(eq(table.userId, owner)).pipe(Effect.map((rows) => rows[0]!.n))
        const kept = Effect.all({
          actions: total(actions),
          clicks: total(clicks),
          views: total(views),
          watches: total(videoWatches),
          searches: total(searches)
        })

        const captureId = yield* ingest(user.id, [
          responseRecord("CreateTweet", { viewer: VIEWER }),
          responseRecord("SearchTimeline"),
          ...browsingRecords("seen"),
          ...browsingRecords("ui")
        ])
        const first = yield* kept
        yield* (yield* CaptureParsing).parse(user.id, captureId)

        assert.deepStrictEqual(first, { actions: 2, clicks: 22, views: 229, watches: 5, searches: 1 })
        assert.deepStrictEqual(yield* kept, first, "parsing the capture again adds nothing")
      }))

    it.effect("pages opened 20 minutes apart: two sessions", () =>
      Effect.gen(function*() {
        const db = yield* Database
        const { user } = yield* ownerFixture
        yield* (yield* Accounts).create(user.id, accountInput(VIEWER.handle))
        const start = Date.UTC(2026, 11, 9, 9)

        yield* ingest(user.id, [
          responseRecord("HomeTimeline", { viewer: VIEWER, capturedAt: start }),
          responseRecord("HomeTimeline", { viewer: VIEWER, capturedAt: start + 20 * 60_000 })
        ])
        const sessions = yield* db.select().from(browsingSessions)
          .where(eq(browsingSessions.userId, user.id as `user_${string}`)).orderBy(browsingSessions.startedAt)

        assert.deepStrictEqual(
          sessions.map((session) => [session.startedAt.epochMilliseconds, session.endedAt.epochMilliseconds]),
          [[start, start], [start + 20 * 60_000, start + 20 * 60_000]]
        )
      }))
  })
})
