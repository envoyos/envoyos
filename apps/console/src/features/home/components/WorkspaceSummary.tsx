/**
 * Each summary can resolve independently of the other workspace services.
 * @stability unstable
 * @since 0.0.1
 */
import { useQuery } from "@envoyos/react/Requests"
import { SkeletonBox } from "@envoyos/ui/skeleton"

import { useScreen } from "../../../hooks/useScreen.ts"
import { elapsedSeconds } from "../../../lib/elapsed.ts"
import type { Entry } from "../../../lib/records.ts"
import { backupReports } from "../../data/model/backupReports.ts"
import { thirtyDayUsage } from "../../intelligence/model/spend.ts"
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

const readings = [
  ["applications", "Registered apps", (rows: ReadonlyArray<Entry>) => rows.length.toLocaleString()],
  ["usage", "AI spend (30 days)", (rows: ReadonlyArray<Entry>) => thirtyDayUsage(rows).spend],
  ["backups", "Last backup", backup]
] as const

function Summary({ reading: [page, label, describe] }: { reading: typeof readings[number] }) {
  const { operator, href } = useScreen()
  const { result } = useQuery(operator.list({ page, since: "1h", id: "", before: "", mode: "all" }))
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

/** @internal */
export function WorkspaceSummary() {
  return (
    <div className="grid grid-cols-2 gap-3 px-3 pb-4 @min-[720px]:px-[22px] @min-[920px]:grid-cols-3">
      {readings.map((reading) => <Summary key={reading[0]} reading={reading} />)}
    </div>
  )
}
