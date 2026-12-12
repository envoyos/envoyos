import { assert, describe, layer } from "@effect/vitest"
import { and, count, eq } from "drizzle-orm"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { Accounts } from "../../../../src/modules/accounts/Accounts.ts"
import {
  accountDaily,
  audienceBreakdown,
  audienceHourly,
  postAnalytics,
  videoDaily
} from "../../../../src/modules/analytics/tables.ts"
import { Database } from "../../../../src/platform/db/Database.ts"
import { accountInput } from "../../../fixtures/Accounts.ts"
import { responseRecord, VIEWER, xResponse } from "../../../fixtures/Captures.ts"
import { ownerFixture } from "../../../fixtures/Users.ts"
import { ingest } from "../../../utils/TestCaptures.ts"
import { TestFeatures } from "../../../utils/TestFeatures.ts"

layer(TestFeatures)("Analytics", (it) => {
  describe("from captures", () => {
    it.effect("the analytics pages of the user's account: posts, days, hours, audience and videos", () =>
      Effect.gen(function*() {
        const db = yield* Database
        const { user } = yield* ownerFixture
        yield* (yield* Accounts).create(user.id, accountInput(VIEWER.handle))
        const owner = user.id as `user_${string}`
        const total = (
          table:
            | typeof postAnalytics
            | typeof accountDaily
            | typeof audienceHourly
            | typeof audienceBreakdown
            | typeof videoDaily
        ) => db.select({ n: count() }).from(table).where(eq(table.userId, owner)).pipe(Effect.map((rows) => rows[0]!.n))
        const kept = Effect.all({
          posts: total(postAnalytics),
          daily: total(accountDaily),
          hourly: total(audienceHourly),
          breakdown: total(audienceBreakdown),
          video: total(videoDaily)
        })
        const pages = [
          "contentPageQuery",
          "accountOverviewDailyQuery",
          "audienceOverviewDataQuery",
          "mediaMetricsQuery"
        ]

        yield* ingest(user.id, pages.map((page) => responseRecord(page, { viewer: VIEWER })))
        const first = yield* kept
        yield* ingest(user.id, pages.map((page) => responseRecord(page, { capturedAt: Date.UTC(2026, 11, 9, 11) })))

        assert.deepStrictEqual(first, { posts: 17, daily: 55, hourly: 75, breakdown: 225, video: 98 })
        assert.deepStrictEqual(yield* kept, first, "the same figures seen again add nothing")
      }))

    it.effect("the analytics pages opened twice in one upload: kept once, not refused", () =>
      Effect.gen(function*() {
        const db = yield* Database
        const { user } = yield* ownerFixture
        yield* (yield* Accounts).create(user.id, accountInput(VIEWER.handle))
        const owner = user.id as `user_${string}`
        const daily = db.select({ n: count() }).from(accountDaily).where(eq(accountDaily.userId, owner)).pipe(
          Effect.map((rows) => rows[0]!.n)
        )

        yield* ingest(user.id, [
          responseRecord("accountOverviewDailyQuery", { viewer: VIEWER }),
          responseRecord("accountOverviewDailyQuery", { viewer: VIEWER, capturedAt: Date.UTC(2026, 11, 9, 11) })
        ])

        assert.strictEqual(yield* daily, 55)
      }))

    it.effect("a post's figures changed: a new row for it", () =>
      Effect.gen(function*() {
        const db = yield* Database
        const { user } = yield* ownerFixture
        yield* (yield* Accounts).create(user.id, accountInput(VIEWER.handle))
        // The first post's impressions, 11 in the fixture, one more.
        const body = xResponse("contentPageQuery")
          .replace(/("metric_type": "Impressions",\s*"metric_value": )11/, (_, metric: string) => `${metric}12`)

        yield* ingest(user.id, [responseRecord("contentPageQuery", { viewer: VIEWER })])
        yield* ingest(user.id, [responseRecord("contentPageQuery", {
          body,
          capturedAt: Date.UTC(2026, 11, 9, 11)
        })])
        const [rows] = yield* db.select({ n: count() }).from(postAnalytics)
          .where(eq(postAnalytics.userId, user.id as `user_${string}`))

        assert.strictEqual(rows?.n, 18)
      }))

    it.effect("a day's report parsed after a newer one of the same day: the newer count stays", () =>
      Effect.gen(function*() {
        const db = yield* Database
        const { user } = yield* ownerFixture
        yield* (yield* Accounts).create(user.id, accountInput(VIEWER.handle))
        const newer = xResponse("accountOverviewDailyQuery").replace(`"count": 73,`, `"count": 80,`)

        yield* ingest(user.id, [
          responseRecord("accountOverviewDailyQuery", { body: newer, capturedAt: Date.UTC(2026, 11, 9, 12) })
        ])
        yield* ingest(user.id, [responseRecord("accountOverviewDailyQuery", { capturedAt: Date.UTC(2026, 11, 9, 10) })])
        const rows = yield* db.select({ count: accountDaily.count }).from(accountDaily).where(and(
          eq(accountDaily.userId, user.id as `user_${string}`),
          eq(accountDaily.metric, "Displayed"),
          eq(accountDaily.verified, true),
          eq(accountDaily.day, DateTime.makeUnsafe(1796256000000))
        ))

        assert.deepStrictEqual(rows, [{ count: 80 }])
      }))

    it.effect("analytics captured signed out: none kept", () =>
      Effect.gen(function*() {
        const db = yield* Database
        const { user } = yield* ownerFixture

        yield* ingest(user.id, [responseRecord("contentPageQuery", { viewer: null })])
        const [rows] = yield* db.select({ n: count() }).from(postAnalytics)
          .where(eq(postAnalytics.userId, user.id as `user_${string}`))

        assert.strictEqual(rows?.n, 0)
      }))
  })
})
