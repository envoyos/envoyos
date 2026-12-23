/**
 * The overview's last backup: when a snapshot last succeeded, and whether the newest attempt failed.
 * @stability unstable
 * @since 0.0.1
 */
import { recoveryReports } from "../../data/model/backupReports.ts"

/**
 * The last successful snapshot across every backup report, or `undefined` when no report has one yet. A passed check
 * succeeded at `at`. A failed one carries its last success in `last`, so `failed` says the newest attempt did not.
 *
 * ```ts
 * import { lastBackup } from "./features/home/model/lastBackup.ts"
 *
 * lastBackup({ external_core_snapshot_status: 1, external_core_snapshot_ms: 1_000 }) // { at: 1000, failed: false }
 * ```
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export function lastBackup(summary: Readonly<Record<string, number>>) {
  const snapshots = recoveryReports(summary).flatMap((report) =>
    report.checks.filter((check) => check.kind === "snapshot")
  )
  if (!snapshots.length) return undefined

  return {
    at: Math.max(...snapshots.map((check) => check.passed ? check.at : check.last)),
    failed: snapshots.some((check) => check.outcome === "Failed")
  }
}
