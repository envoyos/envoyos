/**
 * Schedule details for the selected record.
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomValue } from "@envoyos/react/Runtime"
import { useFormat } from "@envoyos/ui/format-provider"
import { ChevronRightIcon } from "@envoyos/ui/icons"
import { useParams } from "@tanstack/react-router"
import { Option } from "effect"
import { AsyncResult } from "effect/reactivity"

import { display } from "../../../lib/displayValue.ts"
import { schedulesAtom } from "../atoms/schedules.ts"
import { scheduleRule } from "../model/recordName.ts"
import { skipReason } from "../model/runFailure.ts"

/**
 * The open schedule's next run, frequency and run policy. The parent route renders the list and its states.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ScheduleScreen() {
  const format = useFormat()
  const { scheduleId } = useParams({ from: "/_app/schedules/$scheduleId" })
  const schedules = Option.getOrElse(AsyncResult.value(useAtomValue(schedulesAtom)), () => [])
  const row = schedules.find(({ id }) => id === scheduleId)

  if (!row) return null

  const next = row.paused || row.deleted ? null : row.nextAt
  const missed = row.misfire === "skip" ?
    "Skip missed runs"
    : row.misfire === "catch_up_all" ?
    "Catch up to " + String(row.catchUpLimit) + " missed runs"
    : "Run the latest missed occurrence"

  return (
    <section className="@container overflow-hidden rounded-xl border border-hairline">
      <dl className="grid gap-4 bg-panel/40 p-4 @min-[480px]:grid-cols-2">
        {next !== null && (
          <div className="grid gap-1.5">
            <dt className="text-xs text-fg-muted">Next run</dt>
            <dd className="font-medium tabular-nums">{display("nextAt", next, format)}</dd>
          </div>
        )}
        <div className="grid gap-1.5">
          <dt className="text-xs text-fg-muted">Frequency</dt>
          <dd className="font-medium">{scheduleRule(row, format) || "—"}</dd>
        </div>
      </dl>
      {!!row.skipReason && (
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-hairline px-4 py-3 text-xs">
          <span className="text-warning-fg">Skipped</span>
          {skipReason(row.skipReason)}
          {!!row.lastSkippedAt && (
            <time className="ml-auto tabular-nums text-fg-muted">{display("at", row.lastSkippedAt, format)}</time>
          )}
        </p>
      )}
      <details className="group border-t border-hairline text-xs">
        <summary className="focus-ring flex cursor-pointer list-none items-center gap-2 px-4 py-3 text-fg-muted hover:text-fg">
          <ChevronRightIcon size={14} className="group-open:rotate-90" />Run policy
        </summary>
        <div className="grid gap-2 px-4 pb-4">
          <p>{missed}</p>
          {row.expiresAfterMs != null && <p>Expires {format.duration(row.expiresAfterMs)} after the scheduled time.</p>}
          {row.retrySafe === false && <p>Manual runs are disabled for this job.</p>}
        </div>
      </details>
    </section>
  )
}
