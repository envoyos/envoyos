/**
 * Error counters, internal reports and failed traces.
 * @stability unstable
 * @since 0.0.1
 */
import { Empty } from "@envoyos/ui/empty"
import { plainOptions, ViewMenu } from "@envoyos/ui/filter-menu"
import { useFormat } from "@envoyos/ui/format-provider"
import { CircleCheckIcon } from "@envoyos/ui/icons"
import { useState } from "react"

import { QueryState } from "../../../components/QueryState.tsx"
import { StatusValue } from "../../../components/Status.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { display } from "../../../lib/displayValue.ts"
import { errorsAtom } from "../atoms/errors.ts"
import { MetricReading, NotReported, ReadingRow } from "../components/MetricCounters.tsx"
import { ObservabilitySkeleton } from "../components/ObservabilitySkeleton.tsx"
import { SignalRows } from "../components/SignalRows.tsx"
import type { ErrorsPage } from "../model/errorsPage.ts"
import { measurementName, measurementScope } from "../model/measurements.ts"
import { windowLabel } from "../model/window.ts"

/**
 * The errors of the window. With an app filter only that app's failed traces apply.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ErrorsScreen() {
  const { view } = useScreen()

  return (
    <QueryState atom={errorsAtom(view.since, view.app)} name="errors" pending={<ObservabilitySkeleton />}>
      {(errors) => <Errors errors={errors} />}
    </QueryState>
  )
}

function Errors({ errors: { summaries, reported, failures, unavailable } }: { errors: ErrorsPage }) {
  const format = useFormat()
  const { view } = useScreen()
  const missing = unavailable.includes("Failed traces")
  const [operation, setOperation] = useState("")
  const operations = new Set(failures.rows.map((row) => row.operation))
  const selected = operations.has(operation) ? operation : ""
  const visible = selected ? failures.rows.filter((row) => row.operation === selected) : failures.rows
  const lost = unavailable.filter((name) => name !== "Failed traces")

  return (
    <div className="grid min-w-0 gap-6 py-3 pb-8 @min-[720px]:py-4">
      {(summaries.length > 0 || lost.length > 0) && (
        <div className="px-3 @min-[720px]:px-[22px]">
          <ReadingRow>
            {summaries.map((row) => (
              <MetricReading
                key={row.name}
                name={measurementName(row.name)}
                tone={row.value && row.freshness !== "unavailable" ? "danger" : "plain"}
                value={row.freshness === "unavailable" ? <NotReported /> : display(row.name, row.value, format)}
                note={row.freshness === "stale"
                  ? "Out of date"
                  : row.freshness === "current"
                  ? measurementScope(row, view.since) ?? undefined
                  : undefined}
              />
            ))}
            {lost.map((name) => <MetricReading key={name} name={name} value={<StatusValue name="Unavailable" />} />)}
          </ReadingRow>
        </div>
      )}
      <section className="grid min-w-0 gap-3">
        <header className="flex min-h-7 flex-wrap items-center gap-x-3 gap-y-1 px-3 @min-[720px]:px-[22px]">
          <h2 className="text-sm font-medium text-ink">Failures</h2>
          <span className="text-xs text-fg-muted">
            {failures.truncated
              ? "The newest " + failures.rows.length + " of " + windowLabel(view.since)
              : "Over " + windowLabel(view.since)}
          </span>
          {operations.size > 1 && (
            <div className="ml-auto">
              <ViewMenu
                label="Failed operation"
                value={selected || "All operations"}
                options={plainOptions(["All operations", ...[...operations].sort()])}
                onValueChange={(name) => setOperation(name === "All operations" ? "" : name)}
              />
            </div>
          )}
        </header>
        {missing && <p className="px-3 text-[13px] text-fg-muted @min-[720px]:px-[22px]">Couldn’t load failures.</p>}
        {!missing && !failures.rows.length && (
          <div className="mx-3 rounded-xl border border-hairline @min-[720px]:mx-[22px]">
            <Empty
              icon={<CircleCheckIcon />}
              title={"Nothing failed in " + windowLabel(view.since)}
              description="A longer time range may show more."
            />
          </div>
        )}
        {failures.rows.length > 0 && <SignalRows kind="traces" rows={visible} />}
      </section>
      {reported.length > 0 && (
        <section className="grid min-w-0 gap-3">
          <h2 className="px-3 text-sm font-medium text-ink @min-[720px]:px-[22px]">Error reports</h2>
          <SignalRows kind="reports" rows={reported} />
        </section>
      )}
      {view.app && (
        <p className="px-3 text-xs text-fg-muted @min-[720px]:px-[22px]">
          Totals and error reports cover every app. Clear the app filter to see them.
        </p>
      )}
    </div>
  )
}
