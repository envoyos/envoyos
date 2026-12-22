/**
 * Records changes to the enabled application set at scheduler startup.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database } from "@envoyos/database/Database"
import { eq, sql } from "drizzle-orm"
import { Effect } from "effect"

import { publish } from "./Outbox.ts"
import { enabledApps } from "./Schema.ts"

/**
 * Serializes concurrent starts and emits only changes since the last committed registry.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const observeApplications = Effect.fn("Events.observeApplications")(function*(apps: ReadonlyArray<string>) {
  const db = yield* Database
  yield* db.transaction((tx) => Effect.gen(function*() {
    yield* tx.execute(sql`select pg_advisory_xact_lock(hashtextextended('workspace.applications',0))`)
    const previous = new Set((yield* tx.select().from(enabledApps)).map((row) => row.id))
    const next = new Set(apps)
    for (const id of previous) {
      if (next.has(id)) continue
      yield* tx.delete(enabledApps).where(eq(enabledApps.id, id))
      yield* publish(tx, { app: "system", name: "application.disabled", id })
    }
    for (const id of next) {
      if (previous.has(id)) continue
      yield* tx.insert(enabledApps).values({ id })
      yield* publish(tx, { app: "system", name: "application.enabled", id })
    }
  }))
})
