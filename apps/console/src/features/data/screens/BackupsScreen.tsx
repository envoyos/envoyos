import { ResourceList } from "../../../components/ResourceList.tsx"
import { StatusValue } from "../../../components/Status.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { bytes } from "../../../lib/collection.ts"
import { elapsedSeconds } from "../../../lib/elapsed.ts"
import { display, humanize, keyOf } from "../../../lib/records.ts"
import { Readings } from "../../platform/components/Readings.tsx"
import { ArchiveActions } from "../components/ArchiveActions.tsx"
import { RecoveryKit } from "../components/RecoveryKit.tsx"
import { backupReports } from "../model/backupReports.ts"

/**
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function BackupsScreen() {
  const { href, rows } = useScreen()
  const external = backupReports(rows)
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
      value: elapsedSeconds(summary.backup_age_seconds),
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
      warning: !(archive >= 0) || archive >= 660 || !summary.backup_archive_healthy,
      detail: archive >= 0 ? "Checked " + elapsedSeconds(archive) + " ago" : "Awaiting archive checks"
    },
    {
      label: "Recovery test",
      value: !(drill >= 0)
        ? "Unknown"
        : !summary.backup_drill_passed
        ? "Failed"
        : summary.backup_drill_healthy
        ? "Passed"
        : "Stale",
      warning: !(drill >= 0) || !summary.backup_drill_passed || !summary.backup_drill_healthy,
      detail: drill >= 0 ? "Tested " + elapsedSeconds(drill) + " ago" : "No test recorded"
    }
  ]
  return (
    <ResourceList
      rows={points}
      header={
        <section className="grid gap-3 px-3 pt-4 @min-[720px]:px-[22px]">
          <ArchiveActions />
          <RecoveryKit />
        </section>
      }
    >
      <section className="grid gap-3 px-3 py-4 @min-[720px]:px-[22px]">
        {external.map((
          {
            name,
            checks,
            databases,
            inventory,
            remote,
            replicated,
            oldest,
            size,
            gap,
            expected,
            copied,
            listed,
            objectBytes,
            pointBytes,
            duration,
            action
          }
        ) => (
          <section key={name} className="grid gap-3 rounded-lg border border-hairline p-4">
            <h3 className="font-medium wrap-anywhere" title={name}>
              {humanize(name)} <span className="ml-2 text-xs text-fg-muted">PostgreSQL</span>
            </h3>
            <dl className="grid gap-3 @min-[610px]:grid-cols-3">
              {checks.map(({ label, at, last, passed, outcome, earlier }) => (
                <div key={label} className="grid gap-1">
                  <dt className="text-xs text-fg-muted">{label}</dt>
                  <dd>
                    <StatusValue name={outcome} />
                  </dd>
                  <dd className="text-xs text-fg-muted">
                    {at > 0 ? display("started", at) : ""}
                    {!passed && last > 0 && <span className="block">Last passed on {display("started", last)}</span>}
                    {earlier && <span className="block">Earlier snapshot</span>}
                  </dd>
                </div>
              ))}
            </dl>
            {action && <p className="text-sm text-warning-fg">{action}</p>}
            {expected >= 0 && (
              <div className="border-t border-hairline pt-1">
                <Readings
                  items={[
                    ["Files copied", Number.isFinite(copied) ? copied + " of " + expected : "Unknown"],
                    ["File size", Number.isFinite(objectBytes) ? bytes(objectBytes) : "Unknown"],
                    ["File inventory", listed ? "Included" : "Missing"],
                    ["Changes since snapshot", elapsedSeconds(gap)],
                    ["Local database copies", Number.isFinite(pointBytes) ? bytes(pointBytes) : "Unknown"],
                    ["Last test restore", elapsedSeconds(duration)]
                  ]}
                />
                {duration >= 0 && <p className="text-xs text-fg-muted">Restore time excludes host setup.</p>}
              </div>
            )}
            {inventory > 0 && (
              <div className="grid gap-2 border-t border-hairline pt-3 text-sm">
                <p>{bytes(size)} in encrypted backups on {remote ? "S3-compatible storage" : "local disk"}.</p>
                {oldest > 0 && (
                  <p>Oldest off-site snapshot from {display("started", oldest)}. Recovery requires its matching kit.</p>
                )}
                {!remote && !replicated && (
                  <p className="text-warning-fg">
                    The latest off-site copy is unverified. Losing this host could cost you data.
                  </p>
                )}
                <p className="text-xs text-fg-muted">Database usage at {display("started", inventory)}</p>
                {databases.map((db) => (
                  <div key={db.database} className="flex flex-wrap justify-between gap-2 tabular-nums">
                    <span className="mr-auto wrap-anywhere">{db.database}</span>
                    <span>{bytes(db.bytes)}</span>
                    <span className="min-w-24 text-right">
                      {db.connections} {db.connections === 1 ? "connection" : "connections"}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        ))}
        {external.length > 0 && (
          <p className="text-xs text-fg-muted">
            Keep the matching kit off this host. Test sign-in, guest access and delivery separately before reopening the
            installation.
          </p>
        )}
        {(!external.length || points.length > 0 || archive >= 0 || drill >= 0) && (
          <>
            <dl className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,156px),1fr))] gap-3">
              {evidence.map(({ label, value, warning, detail }) => (
                <div key={label} data-surface="card" className="rounded-lg bg-panel p-4">
                  <dt className="text-xs text-fg-muted">{label}</dt>
                  <dd className="mt-2 text-xl font-medium tracking-tight tabular-nums">
                    <span className={warning ? "text-warning-fg" : ""}>{value}</span>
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
                  <div className="mt-3 flex gap-0.5 overflow-x-auto">
                    {points.toReversed().map((point) => (
                      <a
                        key={keyOf(point)}
                        href={href("backups", keyOf(point))}
                        title={display("started", point.started) + " (" + String(point.state) + ")"}
                        aria-label={display("started", point.started) + " (" + String(point.state) + ")"}
                        data-record=""
                        className={"focus-ring h-6 min-w-2 flex-1 rounded-sm transition-opacity duration-150 hover:opacity-75 " +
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
                    Last recovery test on {summary.backup_drill_latest_point ? "the latest" : "an earlier"} checkpoint
                  </h3>
                  <dl className="mt-3 flex flex-wrap gap-x-12 gap-y-3 text-xs">
                    {[
                      ["Restore duration", elapsedSeconds(summary.backup_drill_duration_ms / 1000)],
                      ["Database gap", elapsedSeconds(summary.backup_database_loss_ms / 1000)],
                      ["Object gap", elapsedSeconds(summary.backup_object_loss_ms / 1000)]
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
                <p className="text-fg-muted">No checkpoints or recovery tests yet.</p>
              )}
            </div>
          </>
        )}
      </section>
    </ResourceList>
  )
}
