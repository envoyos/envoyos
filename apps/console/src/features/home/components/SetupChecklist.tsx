/**
 * Check installation readiness without saving a second copy of the operator's configuration.
 * @stability unstable
 * @since 0.0.1
 */
import { useQuery } from "@envoyos/react/Requests"
import { ArrowUpRight, CaretRightIcon, CheckCircle2, CircleAlert } from "@envoyos/ui/icons"
import { useState } from "react"

import { useScreen } from "../../../hooks/useScreen.ts"
import { serviceApp } from "../../../lib/serviceApp.ts"
import { backupReports } from "../../data/model/backupReports.ts"
import { providerNeedsAttention } from "../../settings/model/providerStatus.ts"
import { FirstRun } from "./FirstRun.tsx"

function Checks({ installed, ready }: { installed: number; ready: number }) {
  const { operator, view, href } = useScreen()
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
      title: "Check infrastructure",
      page: "services",
      pending: services._tag === "Initial",
      ready: services._tag === "Success" && services.value.length > 0 && !problems.length,
      detail: services._tag !== "Success" || !services.value.length ?
        "Provider checks unavailable"
        : problems.length ?
        problems.map((row) => row.name).join(", ") + (problems.length === 1 ? " needs attention" : " need attention")
        : "No configuration issues reported"
    },
    {
      title: "Verify recovery",
      page: "backups",
      pending: backups._tag === "Initial",
      ready: external.length ? !pending : verified && archive && restored,
      detail: backups._tag !== "Success" ?
        "Recovery checks unavailable"
        : pending ?
        pending.name + " · " + pending.action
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
      title: "Review applications",
      page: "applications",
      pending: false,
      ready: ready > 0 && ready === installed,
      detail: installed
        ? ready + " of " + installed + " active and healthy"
        : "Optional. Review and install a signed app in Console."
    }
  ] as const

  return (
    <>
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
          const Icon = check.ready ? CheckCircle2 : CircleAlert
          return (
            <li key={check.page}>
              <a href={href(check.page)} className="flex h-full items-start gap-2 p-3 hover:bg-hover @min-[720px]:p-4">
                {check.pending ?
                  <span className="size-4 shrink-0 rounded-full bg-field motion-safe:animate-pulse" /> :
                  (
                    <Icon
                      size={15}
                      className={"mt-0.5 shrink-0 " +
                        (check.ready
                          ? "text-valid-fg"
                          : check.page === "applications"
                          ? "text-fg-muted"
                          : "text-warning-fg")}
                    />
                  )}
                <div className="min-w-0 flex-1">
                  <h3 className="font-medium">{check.title}</h3>
                  <p className="mt-1 wrap-anywhere text-xs text-fg-muted">
                    {check.pending ? "Checking…" : check.detail}
                  </p>
                </div>
                <ArrowUpRight size={14} className="mt-0.5 shrink-0 text-fg-muted" />
              </a>
            </li>
          )
        })}
      </ul>
    </>
  )
}

/** @internal */
export function SetupChecklist() {
  const { operator, view, href } = useScreen()
  const { result } = useQuery(operator.list({ ...view, page: "applications", id: "", before: "" }))
  const [expanded, setExpanded] = useState<boolean>()

  if (result._tag === "Initial") return null
  if (result._tag === "Failure") {
    return (
      <p role="status" className="px-4 pt-4 text-xs text-fg-muted">
        Setup status unavailable. <a className="underline" href={href("applications")}>Check applications</a>
      </p>
    )
  }

  const installed = result.value.flatMap((row) => serviceApp(row).installation ?? [])
  const ready = installed.filter((app) => app.status === "active" && app.healthy)
  const open = expanded ?? !installed.length

  return (
    <section className="mx-3.5 mt-4 rounded-lg border border-hairline @min-[720px]:mx-[22px]">
      <h2>
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setExpanded(!open)}
          className="group flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left font-medium hover:bg-hover"
        >
          <CaretRightIcon size={13} className="text-fg-muted group-aria-expanded:rotate-90" />
          Setup checklist
        </button>
      </h2>
      {open && <Checks installed={installed.length} ready={ready.length} />}
    </section>
  )
}
