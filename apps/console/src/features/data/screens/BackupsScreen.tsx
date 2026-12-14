import { ResourceList } from "../../../components/ResourceList.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { bytes } from "../../../lib/collection.ts"
import { display, keyOf } from "../../../lib/records.ts"

function duration(seconds: number) {
  if (!(seconds >= 0)) return "—"
  if (seconds < 60) return Math.round(seconds) + "s"
  if (seconds < 3600) return Math.floor(seconds / 60) + "m " + Math.floor(seconds % 60) + "s"
  if (seconds < 86400) return Math.floor(seconds / 3600) + "h " + Math.floor(seconds % 3600 / 60) + "m"
  return Math.floor(seconds / 86400) + "d " + Math.floor(seconds % 86400 / 3600) + "h"
}

/**
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function BackupsScreen() {
  const { href, rows } = useScreen()
  const points = rows.filter((row) => row.section !== "Recovery").toSorted((a, b) =>
    Number(b.started) - Number(a.started)
  )
  const summary = Object.fromEntries(
    rows.filter((row) => row.section === "Recovery").map((row) => [String(row.name), Number(row.value)])
  )
  const target = summary.backup_target_ms
  const archive = summary.backup_archive_observed_seconds
  const drill = summary.backup_drill_age_seconds
  const verified = points.filter((point) => point.state === "Verified")
  const evidence = [
    {
      label: "Recovery point age",
      value: duration(summary.backup_age_seconds),
      detail: target >= 0 ? display("started", target) : "No verified checkpoint"
    },
    {
      label: "Protected files",
      value: summary.backup_objects >= 0 ? summary.backup_objects.toLocaleString() : "—",
      detail: summary.backup_bytes >= 0 ? bytes(summary.backup_bytes) + " in object backups" : "No inventory"
    },
    {
      label: "PostgreSQL archive",
      value: !(archive >= 0)
        ? "Unknown"
        : archive >= 660
        ? "Stale"
        : summary.backup_archive_healthy
        ? "Healthy"
        : "At risk",
      warning: !summary.backup_archive_healthy,
      detail: archive >= 0 ? "Checked " + duration(archive) + " ago" : "Awaiting archive checks"
    },
    {
      label: "Isolated restore",
      value: !(drill >= 0)
        ? "Unknown"
        : !summary.backup_drill_passed
        ? "Failed"
        : summary.backup_drill_healthy
        ? "Passed"
        : "Stale",
      warning: !summary.backup_drill_healthy,
      detail: drill >= 0 ? "Tested " + duration(drill) + " ago" : "No drill recorded"
    }
  ]
  return (
    <ResourceList rows={points}>
      <section className="grid gap-3 px-3 py-4 @min-[720px]:px-[22px]">
        <dl className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,156px),1fr))] gap-3">
          {evidence.map(({ label, value, warning, detail }) => (
            <div key={label} data-surface="card" className="rounded-lg bg-panel p-4">
              <dt className="text-xs text-fg-muted">{label}</dt>
              <dd className="mt-2 text-xl font-medium tracking-tight tabular-nums">
                <span className={warning ? "text-warning" : ""}>{value}</span>
              </dd>
              <dd className="mt-1 text-xs text-fg-muted">{detail}</dd>
            </div>
          ))}
        </dl>
        <div className="grid gap-4 rounded-lg border border-hairline p-4">
          {points.length > 0 && (
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-medium">Checkpoint history</h3>
                <span className="text-xs text-fg-muted">{verified.length} of {points.length} verified</span>
              </div>
              <div className="mt-3 flex gap-0.5">
                {points.toReversed().map((point) => (
                  <a
                    key={keyOf(point)}
                    href={href("backups", keyOf(point))}
                    title={display("started", point.started) + " · " + String(point.state)}
                    aria-label={display("started", point.started) + " · " + String(point.state)}
                    className={"h-6 flex-1 rounded-sm hover:opacity-75 " +
                      (point.state === "Verified"
                        ? "bg-teal-500/70"
                        : point.state === "Unusable"
                        ? "bg-danger"
                        : "bg-warning")}
                  />
                ))}
              </div>
              <div className="mt-2 flex flex-wrap justify-between gap-2 text-xs text-fg-muted">
                <span>{display("started", points.at(-1)?.started)}</span>
                {points.length > 1 && <span>{display("started", points[0].started)}</span>}
              </div>
            </div>
          )}
          {drill >= 0 && (
            <div className="border-t border-hairline pt-4">
              <h3 className="font-medium">
                Last drill · {summary.backup_drill_latest_point ? "Latest checkpoint" : "Earlier checkpoint"}
              </h3>
              <dl className="mt-3 flex flex-wrap gap-x-12 gap-y-3 text-xs">
                {[
                  ["Restore duration", duration(summary.backup_drill_duration_ms / 1000)],
                  ["Database gap", duration(summary.backup_database_loss_ms / 1000)],
                  ["Object gap", duration(summary.backup_object_loss_ms / 1000)]
                ].map(([label, value]) => (
                  <div key={label}>
                    <dt className="text-fg-muted">{label}</dt>
                    <dd className="mt-1 text-sm font-medium tabular-nums">{value}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
          {points.length === 0 && !(drill >= 0) && (
            <p className="text-fg-muted">Waiting for the first checkpoint and isolated restore.</p>
          )}
        </div>
      </section>
    </ResourceList>
  )
}
