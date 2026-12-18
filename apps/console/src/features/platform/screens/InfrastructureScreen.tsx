import { Illustration } from "@envoyos/ui/illustration"
import { MetricTrend } from "../../../components/MetricTrend.tsx"
import { SampleStatus } from "../../../components/RecordLinks.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { measurementName, measurementScope, measurementValue, missingHostReadings } from "../../../lib/measurements.ts"
import { keyOf, title } from "../../../lib/records.ts"

const metricLabels = new Map([
  ["database_size_bytes", "PostgreSQL size"],
  ["P95 (ms)", "API latency (p95)"],
  ["Used (GB)", "Memory used"],
  ["Waiting", "Queued jobs"],
  ["Requests", "Request errors"]
])

/** @stability unstable */
export function InfrastructureScreen() {
  const { rows: samples, view } = useScreen()
  const rows = samples.filter((row) => row.name !== "Last sample")
  if (!rows.length) {
    return (
      <section className="grid min-h-[45vh] place-content-center justify-items-center gap-3">
        <Illustration name="Compute" />
        <h2>No resource readings</h2>
        <p className="max-w-xs px-4 text-center text-xs text-fg-muted">
          {samples.some((row) => row.scope === "prometheus")
            ? missingHostReadings()
            : "Check that the metrics collector is running, then refresh."}
        </p>
      </section>
    )
  }
  return (
    <section
      aria-label="Resource metrics"
      className="mx-auto grid max-w-6xl gap-3 p-3 @min-[510px]:grid-cols-2 @min-[720px]:p-[22px] @min-[820px]:grid-cols-3"
    >
      {rows.map((row) => {
        const values = Object.entries(row.values ?? {})
        const [key, value] = values[0] ?? [String(row.name), row.value]
        const label = metricLabels.get(key) ?? measurementName(title(row))
        const unit = key.match(/\(([^)]+)\)$/)?.[1]
        const amount = measurementValue(key, value) + (unit ? " " + unit : "")
        const unavailable = row.freshness === "unavailable"
        const details = [
          measurementScope(row, view.since),
          ...unavailable
            ? []
            : values.slice(1).map(([name, n]) => measurementName(name) + " " + measurementValue(name, n))
        ].filter(Boolean).join(". ")
        return (
          <article key={keyOf(row)} className="flex min-w-0 flex-col rounded-xl border border-hairline bg-panel/40 p-4">
            <header className="flex items-center justify-between gap-2">
              <h2 className="min-w-0 wrap-anywhere text-xs font-medium text-fg-muted">{label}</h2>
              <SampleStatus row={row} details={details} />
            </header>
            <strong className="mt-1 mb-auto wrap-anywhere text-xl font-medium tracking-tight tabular-nums">
              {unavailable ? "—" : amount}
            </strong>
            <MetricTrend row={row} since={view.since} />
          </article>
        )
      })}
    </section>
  )
}
