/**
 * Enforce isolation independently at normal server startup and before privileged mutations.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database } from "@envoyos/database/Database"
import { and, eq, sql } from "drizzle-orm"
import { Clock, Effect } from "effect"

import { RecoveryError } from "../RecoveryPoint.ts"
import { isolation } from "../Schema.ts"
import * as Quarantine from "./Quarantine.ts"

const status = Effect.gen(function*() {
  const db = yield* Database
  const { rows: [host] } = yield* db.execute<{ isolated: boolean; boundary: string | null }>(sql`
    select coalesce(current_setting('workspace.isolated_restore', true) = 'on', false) as isolated,
      nullif(current_setting('workspace.restored_from', true), '') as boundary
  `)
  const [entry] = yield* db.select().from(isolation).where(eq(isolation.id, "installation"))

  return { ...host, entry }
})

/**
 * A standby restored with stale credentials must never start workers or general API routes.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const admit = Effect.fnUntraced(function*(enrollment: boolean) {
  const { isolated, entry, boundary } = yield* status

  if (enrollment) {
    if (!isolated || entry?.phase !== "restored") return yield* new RecoveryError({ reason: "Isolation" })
  } else if (isolated || boundary || (entry && entry.phase !== "released")) {
    return yield* new RecoveryError({ reason: "Isolation" })
  }
})

/**
 * Promotion still requires a deliberate restart without the isolated PostgreSQL setting.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const release = Effect.fn("Recovery.release")(function*(id: string, held: number) {
  yield* admit(true)

  const db = yield* Database
  const report = yield* Quarantine.inspect()

  if (!report.ownerEnrolled || report.counts.workflows !== held) return yield* new RecoveryError({ reason: "Review" })

  const [updated] = yield* db.update(isolation).set({
    phase: "released",
    changed: yield* Clock.currentTimeMillis
  }).where(and(eq(isolation.point, id), eq(isolation.phase, "restored"))).returning()

  if (!updated) return yield* new RecoveryError({ reason: "Conflict" })

  return updated
})
