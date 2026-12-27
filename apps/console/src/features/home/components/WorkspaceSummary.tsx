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
import { applicationsAtom } from "../../platform/atoms/applications.ts"
import { pageInfo } from "../../shell/model/sidebar.ts"
import { overviewSummaryAtom } from "../atoms/overview.ts"
import { lastBackup } from "../model/lastBackup.ts"

function backup(summary: Readonly<Record<string, number>> | null, format: Format) {
  const last = summary ? lastBackup(summary) : undefined
  if (!last) return "None yet"

  const failed = last.failed ? ". The latest attempt failed" : ""
  if (!(last.at > 0)) return last.failed ? "Failed" : "None yet"

  const now = Date.now()
  if (now - last.at < 60_000) return "Just now" + failed

  return format.ago(Math.min(last.at, now), now) + failed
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
      className="panel-surface grid min-w-0 gap-1 rounded-xl bg-panel px-4 py-3 shadow-card outline-none hover:bg-hover focus-ring motion-safe:transition-colors [--surface:var(--color-panel)]"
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

/**
 * The workspace totals: apps, AI spend over 30 days and the last backup.
 * @internal
 */
export function WorkspaceSummary() {
  const format = useFormat()
  const apps = useAtomValue(applicationsAtom)
  const summary = useAtomValue(overviewSummaryAtom)

  return (
    <div className="grid grid-cols-2 gap-3 px-3 pb-3 @min-[560px]:grid-cols-3 @min-[720px]:px-[22px]">
      <Summary
        page="applications"
        label="Apps"
        result={apps}
        describe={(rows) => format.number(rows.length)}
      />
      <Summary
        page="usage"
        label="AI spend, 30 days"
        result={summary}
        describe={({ spend }) => spend === null ? "Unavailable" : format.money(spend)}
      />
      <Summary
        page="backups"
        label="Last backup"
        result={summary}
        describe={({ backups }) => backup(backups, format)}
      />
    </div>
  )
}
