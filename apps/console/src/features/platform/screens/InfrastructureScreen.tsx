import { Illustration } from "@envoyos/ui/illustration"
import { MetricTrend } from "../../../components/MetricTrend.tsx"
import { SampleStatus } from "../../../components/RecordLinks.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { display, keyOf, title } from "../../../lib/records.ts"

/** @stability unstable */
export function InfrastructureScreen() {
  const { rows } = useScreen()
  if (!rows.length) {
    return (
      <section className="grid min-h-[45vh] place-content-center justify-items-center gap-3">
        <Illustration name="Compute" />
        <h2>No resource readings</h2>
        <p className="max-w-xs px-4 text-center text-xs text-fg-muted">
          Check that the metrics collector is running and try a longer time range.
        </p>
      </section>
    )
  }
  return (
    <section
      aria-label="Resource metrics"
      className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,260px),1fr))] gap-3 p-3 @min-[720px]:p-[22px]"
    >
      {rows.map((row) => (
        <article key={keyOf(row)} data-surface="card" className="min-w-0 rounded-lg bg-panel p-4">
          <header className="flex items-center justify-between gap-2">
            <h2 className="min-w-0 wrap-anywhere font-medium">{title(row)}</h2>
            <SampleStatus row={row} />
          </header>
          <div className="mt-2 flex flex-wrap gap-3">
            {row.freshness === "unavailable" ?
              "—" :
              Object.entries(row.values ?? { "": row.value }).map(([label, value]) => (
                <span key={label} className="min-w-0 wrap-anywhere text-xs text-fg-muted">
                  <strong className="text-xl font-medium tracking-tight tabular-nums text-fg">
                    {display(label, value)}
                  </strong>{" "}
                  {label}
                </span>
              ))}
          </div>
          <MetricTrend row={row} />
        </article>
      ))}
    </section>
  )
}
