/**
 * Schedule details for the selected record.
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomValue } from "@envoyos/react/Runtime"
import { useFormat } from "@envoyos/ui/format-provider"
import { useParams } from "@tanstack/react-router"
import { Option } from "effect"
import { AsyncResult } from "effect/reactivity"

import { display } from "../../../lib/displayValue.ts"
import { schedulesAtom } from "../atoms/schedules.ts"
import { skipReason } from "../model/runFailure.ts"

/**
 * Why the open schedule last skipped a run, if it did. The parent route renders the list, the facts and the runs.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ScheduleScreen() {
  const format = useFormat()
  const { scheduleId } = useParams({ from: "/_app/schedules/$scheduleId" })
  const schedules = Option.getOrElse(AsyncResult.value(useAtomValue(schedulesAtom)), () => [])
  const row = schedules.find(({ id }) => id === scheduleId)

  if (!row?.skipReason) return null

  return (
    <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1 rounded-xl border border-hairline px-4 py-3">
      <span className="font-medium text-warning-fg">Last run skipped</span>
      {skipReason(row.skipReason)}
      {!!row.lastSkippedAt && (
        <time className="ml-auto text-xs tabular-nums text-fg-muted">{display("at", row.lastSkippedAt, format)}</time>
      )}
    </p>
  )
}
