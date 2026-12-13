import { useScreen } from "../../../hooks/useScreen.ts"
import { display, keyOf, title } from "../../../lib/records.ts"
import { MetricPlot } from "../components/MetricPlot.tsx"
import type { MetricChart } from "../model/metrics.ts"

/** @stability unstable */
export function MetricsScreen() {
  const { rows, view } = useScreen()
  const charts = rows.filter((row): row is MetricChart => Array.isArray(row.series))
  const cards = rows.filter((row) => !Array.isArray(row.series))
  return (
    <section className="grid gap-3 p-3 @min-[720px]:p-[22px]">
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,145px),1fr))] gap-3">
        {cards.map((row) => (
          <article key={keyOf(row)} className="rounded-lg border border-hairline bg-panel/60 p-4">
            <h2 className="text-xs font-medium text-fg-muted">
              {title(row).replaceAll("_", " ").replace(/([a-z])([A-Z][a-z])/g, "$1 $2")}
            </h2>
            {row.freshness === "unavailable"
              ? <p className="mt-3 text-fg-muted">Unavailable</p>
              : Object.entries(row.values ?? { "": row.value }).map(([key, val]) => (
                <p key={key} className="mt-2 break-words">
                  <strong className="font-mono text-2xl font-medium text-sky tabular-nums tracking-tight">
                    {display(key, val)}
                  </strong>{" "}
                  <span className="text-xs text-fg-muted">{key}</span>
                </p>
              ))}
            {row.freshness === "stale" && <small className="text-warning">Stale sample</small>}
          </article>
        ))}
      </div>
      <header className="mt-2 flex flex-wrap gap-2 items-center justify-between">
        <h2 className="font-medium">Sampled activity</h2>
        <span className="text-xs text-fg-muted">
          {[...new Set(charts.map((row) => row.source))].join(" · ")} · Last {view.since}
        </span>
      </header>
      <div className="grid gap-3 @min-[780px]:grid-cols-2">
        {charts.map((chart) => <MetricPlot key={chart.name} chart={chart} />)}
      </div>
      {!charts.length && <p className="text-fg-muted">No logs or traces returned for this window.</p>}
    </section>
  )
}
