/**
 * Project external receipts independently from joint recovery points.
 * @stability unstable
 * @since 0.0.1
 */
import type { Entry } from "../../../lib/records.ts"

/** @internal */
export function backupReports(rows: ReadonlyArray<Entry>) {
  const values = new Map(rows.filter((row) => row.section === "Recovery").map((row) => [row.name, row.value]))

  return Array.from(values.keys()).flatMap((key) => {
    const name = /^external_([a-z0-9-]+)_snapshot_status$/.exec(String(key))?.[1]
    if (!name) return []

    const prefix = "external_" + name + "_"
    const checks = [
      ["snapshot", "Snapshot"],
      ["check", "Repository check"],
      ["restore", "Isolated restore"]
    ].map(([kind, label]) => {
      const status = values.get(prefix + kind + "_status")
      const at = Number(values.get(prefix + kind + "_ms"))
      return {
        label,
        at,
        passed: status === 1,
        outcome: status === 1 ? "Passed" : status === 2 ? "Stale" : status === 0 ? "Failed" : "Missing",
        earlier: kind === "restore" && status === 1 && values.get(prefix + "restore_latest") === 0
      }
    })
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
      size: Number(values.get(prefix + "repository_bytes")),
      remote: values.get(prefix + "remote") === 1
    }]
  })
}
