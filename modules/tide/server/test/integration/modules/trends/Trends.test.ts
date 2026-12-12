import { assert, describe, layer } from "@effect/vitest"
import { eq } from "drizzle-orm"
import * as Effect from "effect/Effect"
import { Accounts } from "../../../../src/modules/accounts/Accounts.ts"
import { trends } from "../../../../src/modules/trends/tables.ts"
import { Database } from "../../../../src/platform/db/Database.ts"
import { accountInput } from "../../../fixtures/Accounts.ts"
import { responseRecord, VIEWER } from "../../../fixtures/Captures.ts"
import { ownerFixture } from "../../../fixtures/Users.ts"
import { ingest } from "../../../utils/TestCaptures.ts"
import { TestFeatures } from "../../../utils/TestFeatures.ts"

layer(TestFeatures)("Trends", (it) => {
  describe("from captures", () => {
    it.effect("the sidebar's trends: each in its place, the promoted one marked", () =>
      Effect.gen(function*() {
        const db = yield* Database
        const { user } = yield* ownerFixture
        yield* (yield* Accounts).create(user.id, accountInput(VIEWER.handle))

        yield* ingest(user.id, [responseRecord("ExploreSidebar", { viewer: VIEWER })])
        const kept = yield* db.select().from(trends).where(eq(trends.userId, user.id as `user_${string}`))
          .orderBy(trends.position)

        assert.deepStrictEqual(kept.map((trend) => [trend.position, trend.name, trend.promoted]), [
          [1, "XEV9eSTILUXE", true],
          [2, "#CycloneKaani", false],
          [3, "Cameron Green", false]
        ])
      }))
  })
})
