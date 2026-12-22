/**
 * Each summary can resolve independently of the other workspace services.
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomValue } from "@envoyos/react/Runtime"
import type { Format } from "@envoyos/ui/format"
import { useFormat } from "@envoyos/ui/format-provider"
import { SkeletonBox } from "@envoyos/ui/skeleton"
import type { AsyncResult } from "effect/reactivity"

import { useScreen } from "../../../hooks/useScreen.ts"
import { recoveryStatusAtom } from "../../data/atoms/recovery.ts"
import { recoveryReports } from "../../data/model/backupReports.ts"
import { costsAtom } from "../../intelligence/atoms/usage.ts"
import { thirtyDayUsage } from "../../intelligence/model/spend.ts"
import { applicationsAtom } from "../../platform/atoms/applications.ts"
import { pageInfo } from "../../shell/model/sidebar.ts"

function backup(summary: Readonly<Record<string, number>>, format: Format) {
  const snapshots = recoveryReports(summary).flatMap((report) =>
    report.checks.filter((check) => check.kind === "snapshot")
  )

  if (!snapshots.length) return "Unavailable"

  const latest = Math.max(...snapshots.map((check) => check.passed ? check.at : check.last))
  if (!(latest > 0)) return "None yet"

  const now = Date.now()
  if (now - latest < 60_000) return "Just now"

  return format.ago(latest, now)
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

/** @internal */
export function WorkspaceSummary() {
  const format = useFormat()
  const apps = useAtomValue(applicationsAtom)
  const usage = useAtomValue(costsAtom(30))
  const backups = useAtomValue(recoveryStatusAtom)
  const format = useFormat()

  return (
    <div className="grid grid-cols-2 gap-3 px-3 pb-4 @min-[720px]:px-[22px] @min-[920px]:grid-cols-3">
      <Summary
        page="applications"
        label="Registered apps"
        result={apps}
        describe={(rows) => format.number(rows.length)}
      />
      <Summary
        page="usage"
        label="AI spend (30 days)"
        result={usage}
        describe={(rows) => format.money(thirtyDayUsage(rows).spend)}
      />
      <Summary page="backups" label="Last backup" result={backups} describe={(summary) => backup(summary, format)} />
    </div>
  )
}
