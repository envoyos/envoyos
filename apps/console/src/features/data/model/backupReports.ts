/**
 * Project the backup service receipts for each repository.
 * @stability unstable
 * @since 0.0.1
 */
import type { StatusKind } from "@envoyos/ui/status"

/**
 * How one backup check ended. "Database only" means the backup passed without its list of files.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type BackupOutcome = "Passed" | "Database only" | "Stale" | "Failed" | "Missing"

/**
 * A backup check's kind. A partial, stale or missing check warns, because the next step is the owner's.
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const backupOutcomeKinds: Readonly<Record<BackupOutcome, StatusKind>> = {
  Passed: "success",
  "Database only": "warning",
  Stale: "warning",
  Failed: "failed",
  Missing: "warning"
}

/**
 * Group the backup service's flat readings into one report per repository, with each check's outcome and the next
 * step when it did not pass.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export function recoveryReports(summary: Readonly<Record<string, number>>) {
  const values = new Map<string, number>(Object.entries(summary))

  return Array.from(values.keys()).flatMap((key) => {
    const name = /^external_([a-z0-9-]+)_snapshot_status$/.exec(String(key))?.[1]
    if (!name) return []

    const prefix = "external_" + name + "_"
    const listed = values.get(prefix + "listed") === 1
    const failures = [
      "",
      "Free some disk space or allow more space for backups.",
      "Save a new recovery kit, then back up again.",
      "Check the file storage keys and look for missing files.",
      "Check that the database is running, then back up again.",
      "Review the database permissions of your apps.",
      "Check the backup bucket, its keys and the connection.",
      "Backups are full. Raise BACKUP_MAX_MB or keep them off this server."
    ]
    const checks = [
      ["snapshot", "Backup"],
      ["check", "Backup check"],
      ["restore", "Recovery test"],
      ...values.has(prefix + "replica_status") ? [["replica", "Off-site copy"]] : [],
      ...values.has(prefix + "offsite_status") ? [["offsite", "Off-site copy"]] : [],
      ...values.has(prefix + "kit_status") ? [["kit", "Recovery kit match"], ["objects", "File copies"]] : []
    ].map(([kind, label]) => {
      const status = values.get(prefix + kind + "_status")
      const at = Number(values.get(prefix + kind + "_ms"))

      return {
        kind,
        label,
        at,
        last: Number(values.get(prefix + kind + "_last_ms")),
        action: status === 0 && failures[Number(values.get(prefix + kind + "_reason"))] ||
          (kind === "kit" ?
            "Save a new recovery kit, then back up again." :
            kind === "objects" ?
            "Check the file storage, then back up again." :
            kind === "restore" ?
            "Choose Test recovery to try the latest backup." :
            kind === "replica" ?
            "Check the backup bucket in Services, then copy off-site again." :
            kind === "offsite" ?
            "Backups are only on this server. Add a backup bucket in Services." :
            kind === "check"
            ? "Choose Check backup to verify the latest one."
            : "Choose Back up now."),
        passed: status === 1,
        outcome: (status === 1 && kind === "objects" && !listed ?
          "Database only" :
          status === 1
          ? "Passed"
          : status === 2
          ? "Stale"
          : status === 0
          ? "Failed"
          : "Missing") satisfies BackupOutcome as BackupOutcome,
        earlier: kind === "restore" && status === 1 && values.get(prefix + "restore_latest") === 0
      }
    })
    const next = checks.find((check) => !check.passed)
    const inventory = Number(values.get(prefix + "inventory_ms"))
    const databases = Array.from(values.keys()).flatMap((key) => {
      const field = String(key)
      if (!field.startsWith(prefix + "database_") || !field.endsWith("_bytes")) return []

      const database = field.slice((prefix + "database_").length, -6)

      return [{
        database,
        bytes: Number(values.get(key)),
        connections: Number(values.get(field.slice(0, -6) + "_connections"))
      }]
    })

    return [{
      name: name.charAt(0).toUpperCase() + name.slice(1),
      checks,
      inventory,
      databases,
      gap: Number(values.get(prefix + "gap_seconds")),
      expected: Number(values.get(prefix + "expected")),
      copied: Number(values.get(prefix + "objects")),
      listed,
      objectBytes: Number(values.get(prefix + "object_bytes")),
      pointBytes: Number(values.get(prefix + "point_bytes")),
      duration: Number(values.get(prefix + "restore_seconds")),
      action: next?.action,
      services: next?.kind === "replica" || next?.kind === "offsite",
      size: Number(values.get(prefix + "repository_bytes")),
      replicated: values.get(prefix + "replica_status") === 1,
      oldest: Number(values.get(prefix + "oldest_ms")),
      remote: values.get(prefix + "remote") === 1
    }]
  })
}

/**
 * One report of a backup repository.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type BackupReport = ReturnType<typeof recoveryReports>[number]

/**
 * The one answer the Backups page leads with: whether the data is safe, when the last good backup ran and what to do
 * next. `last` is 0 before the first good backup.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface BackupHealth {
  readonly kind: StatusKind
  readonly title: string
  readonly last: number
  readonly action: string | undefined
  /** The next step is in Services. */
  readonly services: boolean
}

/**
 * Judge every repository by its worst one, because one failing repository already means data can be lost.
 *
 * ```ts
 * import { backupHealth, recoveryReports } from "./features/data/model/backupReports.ts"
 *
 * backupHealth(recoveryReports({})).title // "No backup yet"
 * ```
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export function backupHealth(reports: ReadonlyArray<BackupReport>): BackupHealth {
  const backups = reports.flatMap((report) =>
    report.checks.filter((check) => check.kind === "snapshot").map((check) => ({
      report,
      outcome: check.outcome,
      passed: check.passed,
      last: check.passed ? check.at : Math.max(0, check.last || 0)
    }))
  )
  const failing = backups.find((backup) => !backup.passed)
  const report = failing?.report ?? reports.find((each) => each.action)
  const last = backups.length ? Math.min(...backups.map((backup) => backup.last)) : 0
  const next = { last, action: report?.action, services: report?.services ?? false }

  if (failing?.outcome === "Failed") return { ...next, kind: "failed", title: "The last backup failed" }
  if (!last) {
    return {
      ...next,
      kind: "neutral",
      title: "No backup yet",
      action: "Start the first one now, or wait for the daily backup."
    }
  }
  if (failing) return { ...next, kind: "warning", title: "Your last backup is too old" }
  if (report) return { ...next, kind: "warning", title: "Backed up, with one thing to fix" }

  return { ...next, kind: "success", title: "Your data is backed up" }
}
