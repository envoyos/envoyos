import { assert, describe, layer } from "@effect/vitest"
import { eq } from "drizzle-orm"
import * as Effect from "effect/Effect"
import { AuditLog } from "../../../../src/modules/audit/AuditLog.ts"
import { auditEvents } from "../../../../src/modules/audit/tables.ts"
import { Database } from "../../../../src/platform/db/Database.ts"
import { ownerFixture, testClient } from "../../../fixtures/Users.ts"
import { TestFeatures } from "../../../utils/TestFeatures.ts"

layer(TestFeatures)("AuditLog", (it) => {
  describe("list", () => {
    it.effect("the user's entries, newest first, a page at a time", () =>
      Effect.gen(function*() {
        const audit = yield* AuditLog
        const db = yield* Database
        const { user } = yield* ownerFixture
        for (const summary of ["first", "second", "third"]) {
          yield* audit.record(db, { userId: user.id, kind: "signedIn", summary, client: testClient })
        }

        const first = yield* audit.list(user.id, { size: 2 })
        const second = yield* audit.list(user.id, { size: 2, after: first.next! })

        assert.deepStrictEqual(first.items.map((event) => event.summary), ["third", "second"])
        assert.deepStrictEqual(second.items.map((event) => event.summary), ["first"])
        assert.strictEqual(second.next, null)
      }))

    it.effect("never another user's entries", () =>
      Effect.gen(function*() {
        const audit = yield* AuditLog
        const db = yield* Database
        const owner = yield* ownerFixture
        const other = yield* ownerFixture
        yield* audit.record(db, { userId: owner.user.id, kind: "signedIn", summary: "owner's", client: testClient })

        assert.deepStrictEqual((yield* audit.list(other.user.id, { size: 10 })).items, [])
      }))

    it.effect("keeps no address, only its hash", () =>
      Effect.gen(function*() {
        const audit = yield* AuditLog
        const db = yield* Database
        const { user } = yield* ownerFixture
        yield* audit.record(db, { userId: user.id, kind: "signedIn", summary: "s", client: testClient })

        const rows = yield* db.select().from(auditEvents).where(eq(auditEvents.userId, user.id as `user_${string}`))

        assert.match(rows[0]!.ipHash, /^[0-9a-f]{32}$/)
        assert.notInclude(JSON.stringify(rows), testClient.address)
      }))
  })
})
