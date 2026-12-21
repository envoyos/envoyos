/**
 * Sanitized backup evidence for owner queries and alerting.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database } from "@envoyos/database/Database"
import { Missing } from "@envoyos/sdk/Errors"
import { desc, eq } from "drizzle-orm"
import { Clock, Effect, Metric } from "effect"

import { checks, points } from "./Schema.ts"

/**
 * List the latest attempts including interruptions and failed transfers.
 *
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const list = Effect.gen(function*() {
  const db = yield* Database

  return yield* db.select().from(points).orderBy(desc(points.started)).limit(100)
})

/**
 * Return a single operational record without exposing the signed archive. An unknown checkpoint fails `Missing`.
 *
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const inspect = Effect.fnUntraced(function*(id: string) {
  const db = yield* Database
  const [point] = yield* db.select().from(points).where(eq(points.id, id))

  if (!point) return yield* new Missing()

  return point
})

/**
 * A stale or missing monitor cannot imply successful protection.
 *
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const summary = Effect.gen(function*() {
  const db = yield* Database
  const [point] = yield* db.select().from(points).where(eq(points.state, "Verified")).orderBy(desc(points.target))
    .limit(1)
  const reports = yield* db.select().from(checks)
  const wal = reports.find((row) => row.kind === "archive")
  const drill = reports.find((row) => row.kind === "drill")
  const success = reports.find((row) => row.kind === "last-success")
  const now = yield* Clock.currentTimeMillis
  const age = (ms?: number | null) => ms == null ? -1 : Math.max(0, (now - ms) / 1000)

  return {
    backup_target_ms: point?.target ?? -1,
    backup_age_seconds: age(point?.target),
    backup_verified_age_seconds: age(point?.verified),
    backup_drill_latest_point: Number(!!point && drill?.point === point.id),
    backup_drill_passed: drill ? Number(drill.healthy) : -1,
    backup_archive_observed_seconds: age(wal?.at),
    backup_objects: point?.count ?? -1,
    backup_bytes: point?.bytes ?? -1,
    backup_archive_age_seconds: age(wal?.archived),
    backup_oldest_seconds: age(wal?.oldest),
    backup_pending_segments: wal?.pending ?? -1,
    backup_disk_free_bytes: wal?.free ?? -1,
    backup_archive_failures: wal?.failures ?? -1,
    backup_archive_healthy: Number(!!wal?.healthy && age(wal.at) < 660 && !!wal.archived && age(wal.archived) < 900),
    backup_last_success_seconds: age(success?.at),
    backup_drill_age_seconds: age(drill?.at),
    backup_drill_duration_ms: drill?.duration ?? -1,
    backup_database_loss_ms: drill?.databaseLoss ?? -1,
    backup_object_loss_ms: drill?.objectLoss ?? -1,
    backup_drill_healthy: Number(!!drill?.healthy && age(drill.at) < 691200)
  }
})

/**
 * Report health independently of sampling. Negative measurements mean unknown.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const collect = Effect.gen(function*() {
  const values = yield* summary

  for (const [name, value] of Object.entries(values)) {
    yield* Metric.update(Metric.gauge("platform_" + name), value)
  }
})
