/**
 * Each summary can resolve independently of the other workspace services.
 * @stability unstable
 * @since 0.0.1
 */
import { useQuery } from "@envoyos/react/Requests"
import { useAtomValue } from "@envoyos/react/Runtime"
import { SkeletonBox } from "@envoyos/ui/skeleton"
import type { AsyncResult } from "effect/reactivity"

import { useScreen } from "../../../hooks/useScreen.ts"
import { elapsedSeconds } from "../../../lib/elapsed.ts"
import type { Entry } from "../../../lib/records.ts"
import { backupReports } from "../../data/model/backupReports.ts"
import { thirtyDayUsage } from "../../intelligence/model/spend.ts"
import { applicationsAtom } from "../../platform/atoms/applications.ts"
import { pageInfo } from "../../shell/model/sidebar.ts"

function backup(rows: ReadonlyArray<Entry>) {
  const snapshots = backupReports(rows).flatMap((report) => report.checks.filter((check) => check.kind === "snapshot"))

  if (!snapshots.length) return "Unavailable"

  const latest = Math.max(...snapshots.map((check) => check.passed ? check.at : check.last))
  if (!(latest > 0)) return "None yet"

  const age = Math.max(0, (Date.now() - latest) / 1000)
  if (age < 60) return "Just now"

  return elapsedSeconds(age).replace(/ 0[mhs]$/, "") + " ago"
}

type Page = "applications" | "usage" | "backups"

function Summary<A>({ page, label, result, describe }: {
  page: Page
  label: string
  result: AsyncResult.AsyncResult<A, unknown>
  describe: (value: A) => string
}) {
  const { href } = useScreen()
  const [, , Icon] = pageInfo(page)

  return (
    <a
      href={href(page)}
      className="grid min-w-0 gap-2 rounded-lg border border-hairline bg-panel/50 p-3 hover:bg-hover motion-safe:transition-colors @min-[720px]:p-4"
    >
      <span className="flex items-center gap-2 text-xs text-fg-muted">
        <Icon size={14} className="shrink-0" />
        {label}
      </span>
      <span className="flex min-h-6 items-center text-base font-medium tabular-nums wrap-anywhere">
        {result._tag === "Initial"
          ? (
            <span role="status" className="flex">
              <SkeletonBox width={64} height={16} />
              <span className="sr-only">Loading {label}</span>
            </span>
          )
          : result._tag === "Failure"
          ? "Unavailable"
          : describe(result.value)}
      </span>
    </a>
  )
}

const list = { since: "1h", id: "", before: "", mode: "all" } as const

/** @internal */
export function WorkspaceSummary() {
  const { operator } = useScreen()
  const apps = useAtomValue(applicationsAtom)
  const usage = useQuery(operator.list({ ...list, page: "usage" })).result
  const backups = useQuery(operator.list({ ...list, page: "backups" })).result

  return (
    <div className="grid grid-cols-2 gap-3 px-3 pb-4 @min-[720px]:px-[22px] @min-[920px]:grid-cols-3">
      <Summary
        page="applications"
        label="Registered apps"
        result={apps}
        describe={(rows) => rows.length.toLocaleString()}
      />
      <Summary page="usage" label="AI spend (30 days)" result={usage} describe={(rows) => thirtyDayUsage(rows).spend} />
      <Summary page="backups" label="Last backup" result={backups} describe={backup} />
    </div>
  )
}
