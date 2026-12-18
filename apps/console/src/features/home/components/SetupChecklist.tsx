/**
 * Check installation readiness without saving a second copy of the operator's configuration.
 * @stability unstable
 * @since 0.0.1
 */
import { useQuery } from "@envoyos/react/Requests"
import { ArrowUpRight } from "@envoyos/ui/icons"
import { Skeleton } from "@envoyos/ui/skeleton"
import { StatusMark } from "@envoyos/ui/status"

import { useScreen } from "../../../hooks/useScreen.ts"
import { serviceApp } from "../../../lib/serviceApp.ts"
import { backupReports } from "../../data/model/backupReports.ts"
import { providerNeedsAttention } from "../../settings/model/providerStatus.ts"
import { FirstRun } from "./FirstRun.tsx"

/** @internal */
export function SetupChecklist() {
  const { operator, view, href } = useScreen()
  const { result: apps } = useQuery(operator.list({ ...view, page: "applications", id: "", before: "" }))
  const installed = apps._tag === "Success" ? apps.value.flatMap((row) => serviceApp(row).installation ?? []) : []
  const ready = installed.filter((app) => app.status === "active" && app.healthy)
  const { result: services } = useQuery(operator.list({ ...view, page: "services", id: "", before: "" }))
  const { result: backups } = useQuery(operator.list({ ...view, page: "backups", id: "", before: "" }))
  const problems = services._tag === "Success" ? services.value.filter(providerNeedsAttention) : []
  const recovery = new Map(
    backups._tag === "Success"
      ? backups.value.filter((row) => row.section === "Recovery").map((row) => [row.name, row.value])
      : []
  )
  const archive = recovery.get("backup_archive_healthy") === 1
  const restored = recovery.get("backup_drill_healthy") === 1
  const verified = Number(recovery.get("backup_age_seconds")) >= 0
  const external = backups._tag === "Success" ? backupReports(backups.value) : []
  const pending = external.find((report) => report.checks.some((check) => !check.passed))
  const checks = [
    {
      title: "Check services",
      page: "services",
      pending: services._tag === "Initial",
      ready: services._tag === "Success" && services.value.length > 0 && !problems.length,
      detail: services._tag !== "Success" || !services.value.length ?
        "Service checks unavailable"
        : problems.length ?
        "Review " + problems.map((row) => row.name).join(", ")
        : "No issues found"
    },
    {
      title: "Verify recovery",
      page: "backups",
      pending: backups._tag === "Initial",
      ready: external.length ? !pending : verified && archive && restored,
      detail: backups._tag !== "Success" ?
        "Recovery checks unavailable"
        : pending ?
        "Review " + pending.name + ". " + pending.action
        : external.length ?
        "Scheduled recovery checks passed"
        : !verified ?
        "Create a verified checkpoint"
        : !archive ?
        "Check the PostgreSQL archive"
        : !restored ?
        "Run an isolated restore test"
        : "Archive and restore checks passed"
    },
    {
      title: "Review installed apps",
      page: "applications",
      pending: apps._tag === "Initial",
      ready: ready.length > 0 && ready.length === installed.length,
      detail: apps._tag === "Failure"
        ? "App status unavailable"
        : installed.length
        ? ready.length + " of " + installed.length + (installed.length === 1 ? " app ready" : " apps ready")
        : "Install an app when you’re ready."
    }
  ] as const

  return (
    <section
      aria-label="Setup checklist"
      className="mx-3 mb-4 overflow-hidden rounded-lg border border-hairline @min-[720px]:mx-[22px]"
    >
      <FirstRun
        destination={!external[0]?.inventory
          ? "unknown"
          : external[0].remote || external[0].replicated
          ? "remote"
          : "local"}
        verified={external.length ? !pending : verified && archive && restored}
      />
      <ul className="grid divide-y divide-hairline border-t border-hairline @min-[720px]:grid-cols-3 @min-[720px]:divide-x @min-[720px]:divide-y-0">
        {checks.map((check) => {
          const kind = check.ready ? "success" : check.page === "applications" ? "neutral" : "warning"
          return (
            <li key={check.page} className="grid">
              <Skeleton loading={check.pending} label={check.title} className="grid [&>[skullet-pane]]:h-full">
                <a
                  href={href(check.page)}
                  className="flex h-full items-start gap-2 p-3 hover:bg-hover @min-[720px]:p-4"
                >
                  <span className="mt-0.5 shrink-0">
                    <StatusMark kind={kind} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <h3 className="font-medium">{check.title}</h3>
                    <p className="mt-1 min-h-8 wrap-anywhere text-xs text-fg-muted">
                      {check.detail}
                    </p>
                  </div>
                  <ArrowUpRight size={14} className="mt-0.5 shrink-0 text-fg-muted" />
                </a>
              </Skeleton>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
