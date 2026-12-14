/**
 * Enforce isolation independently at normal server startup and before privileged mutations.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database } from "@envoyos/database/Database"
import { and, eq, sql } from "drizzle-orm"
import { Clock, Config, Effect } from "effect"

import * as Repository from "../archive/Repository.ts"
import { migration } from "../Backup.ts"
import * as Inventory from "../objects/Inventory.ts"
import { RecoveryError } from "../RecoveryPoint.ts"
import { isolation, points } from "../Schema.ts"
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
 * Check the physical cluster's pre-target marker and the exact release before revoking credentials.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const prepare = Effect.fn("Recovery.prepare")(function*(id: string) {
  const { isolated, entry, boundary } = yield* status

  if (!isolated) return yield* new RecoveryError({ reason: "Isolation" })

  const db = yield* Database
  const point = yield* Repository.read(id)
  const { backupId, timeline, targetTime } = point.database

  if (boundary !== [backupId, timeline, targetTime].join("/")) return yield* new RecoveryError({ reason: "Conflict" })

  const revision = yield* Config.String("REVISION")
  const image = yield* Config.String("IMAGE")
  const environment = yield* Config.String("ENVIRONMENT")

  if (
    point.environment !== environment || point.revision !== revision || point.image !== image ||
    point.migration !== (yield* migration)
  ) return yield* new RecoveryError({ reason: "Release" })

  const [original] = yield* db.select().from(points).where(eq(points.id, id))

  if (original?.state !== "Pending" || original.started !== point.started) {
    return yield* new RecoveryError({ reason: "Conflict" })
  }

  if (!entry || (entry.point !== id && entry.phase === "released")) {
    const changed = yield* Clock.currentTimeMillis
    const sealed = { point: id, phase: "sealed", changed } as const

    yield* db.insert(isolation).values({ id: "installation", ...sealed }).onConflictDoUpdate({
      target: isolation.id,
      set: sealed,
      setWhere: eq(isolation.phase, "released")
    })
  } else if (entry.point !== id) return yield* new RecoveryError({ reason: "Conflict" })

  const current = (yield* status).entry

  if (current?.point !== id || current.phase === "released") return yield* new RecoveryError({ reason: "Conflict" })
  if (current.phase === "restored") return current

  yield* Quarantine.quarantine()

  const restored = yield* Inventory.restore(point.objects.digest)

  if (
    restored.targetTime !== point.database.targetTime || restored.count !== point.objects.count ||
    restored.bytes !== point.objects.bytes
  ) return yield* new RecoveryError({ reason: "Incomplete" })

  const [updated] = yield* db.update(isolation).set({
    phase: "restored",
    changed: yield* Clock.currentTimeMillis
  }).where(and(eq(isolation.point, id), eq(isolation.phase, "quarantined"))).returning()

  if (!updated) return yield* new RecoveryError({ reason: "Conflict" })

  return updated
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
