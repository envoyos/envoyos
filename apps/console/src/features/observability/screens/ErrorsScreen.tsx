/**
 * Error counters, internal reports and failed traces.
 * @stability unstable
 * @since 0.0.1
 */
import { plainOptions, ViewMenu } from "@envoyos/ui/filter-menu"
import { useFormat } from "@envoyos/ui/format-provider"
import { useState } from "react"

import { QueryState } from "../../../components/QueryState.tsx"
import { StatusValue } from "../../../components/Status.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { display } from "../../../lib/displayValue.ts"
import { errorsAtom } from "../atoms/errors.ts"
import { NotReported } from "../components/MetricCounters.tsx"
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
  const count = failures.truncated
    ? "(newest " + failures.rows.length + ")"
    : "(" + failures.rows.length + ")"

  return (
    <>
      <section className="grid gap-3 p-3 @min-[720px]:p-[22px]">
        {view.app && (
          <p className="text-xs text-fg-muted">Clear the app filter to see workspace errors and internal reports.</p>
        )}
        <div className="empty:hidden flex flex-wrap gap-x-8 gap-y-3 rounded-xl border border-hairline bg-panel/40 px-4 py-3">
          {summaries.map((row) => (
            <article key={row.name} className="min-w-0">
              <h2 className="text-xs text-fg-muted">{measurementName(row.name)}</h2>
              <p className="mt-1 text-lg font-medium tabular-nums wrap-anywhere">
                {row.freshness === "unavailable"
                  ? <NotReported />
                  : display(row.name, row.value, format)}
              </p>
              {row.freshness === "current" && (
                <small className="text-fg-muted">{measurementScope(row, view.since)}</small>
              )}
              {row.freshness === "stale" && <StatusValue name="Stale sample" />}
            </article>
          ))}
          {unavailable.filter((name) => name !== "Failed traces").map((name) => (
            <article key={name} className="min-w-0">
              <h2 className="text-xs text-fg-muted">{name}</h2>
              <p className="mt-1 text-lg font-medium">
                <StatusValue name="Unavailable" />
              </p>
            </article>
          ))}
        </div>
        <header className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 font-medium">
            Failed traces {missing ? <StatusValue name="Unavailable" /> : count}
          </h2>
          <div className="flex flex-wrap items-center gap-3 text-xs text-fg-muted">
            <span>Samples from {windowLabel(view.since)}</span>
            {operations.size > 1 && (
              <ViewMenu
                label="Failed operation"
                value={selected || "All operations"}
                options={plainOptions(["All operations", ...[...operations].sort()])}
                onValueChange={(name) => setOperation(name === "All operations" ? "" : name)}
              />
            )}
          </div>
        </header>
        {!missing && !failures.rows.length && <p className="text-fg-muted">No failed traces in this time range.</p>}
      </section>
      {failures.rows.length > 0 && <SignalRows kind="traces" rows={visible} />}
      {reported.length > 0 && (
        <>
          <h2 className="px-3 @min-[720px]:px-[22px] py-4 font-medium">Internal reports ({reported.length})</h2>
          <SignalRows kind="reports" rows={reported} />
        </>
      )}
    </>
  )
}
