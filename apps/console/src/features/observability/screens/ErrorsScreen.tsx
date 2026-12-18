import { StatusValue } from "../../../components/Status.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { measurementName, measurementScope } from "../../../lib/measurements.ts"
import { display, keyOf, title } from "../../../lib/records.ts"
import { MetricGrid } from "../components/MetricPlot.tsx"
import { SignalRows } from "../components/SignalRows.tsx"
import { metricCharts } from "../model/metrics.ts"

/** @stability unstable */
export function ErrorsScreen() {
  const { rows, href, view } = useScreen()
  const failures = rows.filter((row) => row.section === "Failures")
  const reported = rows.filter((row) => row.section === "Reported")
  const summaries = rows.filter((row) =>
    row.section !== "Reported" && row.section !== "Failures" && row.name !== "Last sample" &&
    row.name !== "Failed traces"
  )
  const missing = rows.some((row) => row.name === "Failed traces" && row.freshness === "unavailable")
  const charts = metricCharts(failures, []).filter((chart) =>
    chart.name === "Traces by operation" || chart.unit === "ms"
  )
  return (
    <>
      <section className="grid gap-3 p-3 @min-[720px]:p-[22px]">
        {view.app && (
          <p className="text-xs text-fg-muted">Clear the app filter to see workspace errors and internal reports.</p>
        )}
        <div className="empty:hidden grid gap-3 grid-cols-[repeat(auto-fit,minmax(min(100%,185px),1fr))]">
          {summaries.map((row) => (
            <article
              key={keyOf(row)}
              className="min-w-0 rounded-lg border border-hairline bg-panel/50 p-3 @min-[720px]:p-4"
            >
              <h2 className="text-xs text-fg-muted">{measurementName(title(row))}</h2>
              <p className="mt-2 min-h-7 text-xl font-medium tabular-nums wrap-anywhere">
                {row.freshness === "unavailable"
                  ? <StatusValue name="Unavailable" />
                  : display(String(row.name), row.value ?? row.count ?? row.values)}
              </p>
              {row.freshness === "current" && (
                <small className="text-fg-muted">{measurementScope(row, view.since)}</small>
              )}
              {row.freshness === "stale" && <StatusValue name="Stale sample" />}
              {typeof row.trace === "string" && (
                <a className="inline-block mt-2 text-xs hover:underline" href={href("traces", row.trace)}>
                  Open trace →
                </a>
              )}
            </article>
          ))}
        </div>
        <header className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 font-medium">
            Failed traces {missing ? <StatusValue name="Unavailable" /> : "(" + failures.length + ")"}
          </h2>
          <span className="text-xs text-fg-muted">Sampled over the last {view.since} (UTC)</span>
        </header>
        <MetricGrid charts={charts} />
        {!missing && !failures.length && <p className="text-fg-muted">No failed traces in this time range.</p>}
      </section>
      {failures.length > 0 && <SignalRows rows={failures} />}
      {reported.length > 0 && (
        <>
          <h2 className="px-3 @min-[720px]:px-[22px] py-4 font-medium">Internal reports ({reported.length})</h2>
          <SignalRows rows={reported} />
        </>
      )}
    </>
  )
}
