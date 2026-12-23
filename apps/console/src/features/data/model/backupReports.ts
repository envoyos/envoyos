/**
 * Project the backup service receipts for each repository.
 * @stability unstable
 * @since 0.0.1
 */
import type { StatusKind } from "@envoyos/ui/status"

/**
 * How one backup check ended. "Database only" means the snapshot passed without its file inventory.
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
      "Free disk space or increase the archive budget.",
      "Pair the snapshot with its matching kit.",
      "Check the reader credentials and missing files.",
      "Check PostgreSQL and the backup manifest.",
      "Review the app roles and migration permissions.",
      "Check the repository, credentials and connection.",
      "Raise BACKUP_MAX_MB or move backups off the host. Expired points were already pruned."
    ]
    const checks = [
      ["snapshot", "Snapshot"],
      ["check", "Repository check"],
      ["restore", "Isolated restore"],
      ...values.has(prefix + "replica_status") ? [["replica", "Off-site copy"]] : [],
      ...values.has(prefix + "offsite_status") ? [["offsite", "Off-site copy"]] : [],
      ...values.has(prefix + "kit_status") ? [["kit", "Matching kit"], ["objects", "Object copies"]] : []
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
            "Save a new kit, then take a snapshot." :
            kind === "objects" ?
            "Verify storage access and copy the missing files." :
            kind === "restore" ?
            "Choose Test recovery to rehearse the latest backup." :
            kind === "replica" ?
            "Check the backup bucket in Services and retry the off-site copy." :
            kind === "offsite" ?
            "Backups stay on this host, so losing it loses your data. Add a backup bucket in Services." :
            kind === "check"
            ? "Choose Check archive to verify the latest backup."
            : "Choose Back up now and check the result."),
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
