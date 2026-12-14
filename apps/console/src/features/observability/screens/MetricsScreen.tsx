import { delivery } from "@envoyos/protocol/Telemetry"
import { Schema } from "effect"
import { useScreen } from "../../../hooks/useScreen.ts"
import { display, keyOf, title } from "../../../lib/records.ts"
import { MetricPlot } from "../components/MetricPlot.tsx"
import type { MetricChart } from "../model/metrics.ts"

/** @stability unstable */
export function MetricsScreen() {
  const { rows, view } = useScreen()
  const charts = rows.filter((row): row is MetricChart => Array.isArray(row.series))
  const health = rows.find((row) => row.delivery)?.delivery
  const cards = rows.filter((row) =>
    !row.delivery && row.name !== "total_seconds" && row.name !== "machines_busy" && !Array.isArray(row.series)
  )
  const jobs = cards.find((row) => row.name === "installed_jobs_running")?.value
  const capacity = cards.find((row) => row.name === "installed_jobs_capacity")?.value
  return (
    <section className="grid gap-3 p-3 @min-[720px]:p-[22px]">
      <div className="grid grid-cols-2 @min-[540px]:grid-cols-3 @min-[860px]:grid-cols-5 gap-3">
        {cards.filter((row) => !String(row.name).startsWith("installed_jobs_")).map((row) => (
          <article
            key={keyOf(row)}
            className="min-w-0 rounded-lg border border-hairline bg-panel/60 p-3"
            title={row.scope === "process" ? "Since process start" : undefined}
          >
            <h2 className="text-xs font-medium text-fg-muted">
              {(labels[title(row)] ?? title(row)).replaceAll("_", " ").replace(/([a-z])([A-Z][a-z])/g, "$1 $2")}
            </h2>
            {row.freshness === "unavailable"
              ? <p className="mt-3 text-fg-muted">Unavailable</p>
              : Object.entries(row.values ?? { "": row.value }).map(([key, val]) => (
                <p key={key} className="mt-2 break-words">
                  <strong className="font-mono text-xl font-medium text-sky tabular-nums tracking-tight">
                    {measurement(String(row.name), key, val)}
                  </strong>{" "}
                  <span className="text-xs text-fg-muted">{key}</span>
                </p>
              ))}
            {row.freshness === "stale" && <small className="text-warning">Stale sample</small>}
          </article>
        ))}
      </div>
      {typeof capacity === "number" && capacity > 0 && typeof jobs === "number" && (
        <section className="flex flex-wrap items-center gap-3 border border-hairline rounded-lg p-3 text-xs">
          <h2>Installed jobs</h2>
          <div className="flex-1 min-w-12 bg-selected rounded-full h-1.5">
            <div
              className="bg-sky-500 h-full rounded-full"
              style={{ width: Math.min(100, jobs / capacity * 100) + "%" }}
            />
          </div>
          <span className="tabular-nums text-fg-muted">{jobs} / {capacity} concurrent jobs</span>
        </section>
      )}
      {Schema.is(delivery)(health) && <Delivery health={health} />}
      <header className="mt-2 flex flex-wrap gap-2 items-center justify-between">
        <h2 className="font-medium">Sampled activity</h2>
        <span className="text-xs text-fg-muted">
          {[...new Set(charts.map((row) => row.source)), "Last " + view.since, "UTC"].join(" · ")}
        </span>
      </header>
      <div className="grid gap-3 @min-[780px]:grid-cols-2">
        {charts.map((chart) => <MetricPlot key={chart.name} chart={chart} />)}
      </div>
      {!charts.length && <p className="text-fg-muted">No logs or traces returned for this window.</p>}
    </section>
  )
}

const labels: Record<string, string> = {
  requests: "Requests",
  server_errors: "Server errors",
  p95_seconds: "P95 latency",
  workflows_queued: "Ready to run",
  workflows_oldest_seconds: "Oldest queued",
  machines_stale: "Stale workers",
  machines_utilization_percent: "Paired utilization",
  machines_slots: "Paired slots"
}

function measurement(name: string, key: string, val: unknown) {
  if (typeof val !== "number") return display(key, val)
  if (name === "p95_seconds") return display("durationMs", val * 1000)
  if (name.endsWith("_seconds")) return display(key, val) + " s"
  if (name === "Throughput") return display(key, val) + " /s"
  if (name === "Error ratio" || name.endsWith("_percent")) return display(key, val) + "%"
  return display(key, val)
}

function Delivery({ health }: { health: typeof delivery.Type }) {
  const { provider, errors, counts, since } = health
  const signals = [
    ...provider === "local" ? [] : ["traces", "logs", "metrics"],
    "errors"
  ]
  return (
    <section className="rounded-lg border border-hairline text-xs">
      <header className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-hairline">
        <h2 className="font-medium text-[13px]">Signal delivery</h2>
        <span className="text-fg-muted">
          {display("", counts.redacted_messages ?? 0)} messages redacted
          {counts.application_dropped
            ? " · " + display("", counts.application_dropped) + " app measurements throttled"
            : ""}
        </span>
        <span className="text-fg-muted">This process since {display("at", since)}</span>
      </header>
      <div className="grid grid-cols-2 @min-[780px]:grid-cols-4 gap-4 p-4">
        {provider === "local" && <p className="col-span-2 text-fg-muted">Local history · No remote exporter</p>}
        {signals.map((signal) => {
          const error = signal === "errors"
          const accepted = counts[error ? "errors_reported" : signal + "_exported"] ?? 0
          const lost = (counts[signal + "_dropped"] ?? 0) + (error ? counts.errors_rejected ?? 0 : 0)
          const total = accepted + lost
          return (
            <article key={signal}>
              <h3 className="capitalize">
                {signal === "metrics" ? "Metric points" : signal}{" "}
                <span className="text-fg-muted">· {error ? errors : provider}</span>
              </h3>
              <div className="flex w-full my-2 h-1 overflow-hidden bg-selected rounded-full">
                {total > 0 && (
                  <>
                    <div className="bg-sky-500" style={{ width: accepted / total * 100 + "%" }} />
                    {!!lost && <div className="bg-danger min-w-0.5 grow" />}
                  </>
                )}
              </div>
              <div className="flex flex-wrap justify-between gap-1 text-fg-muted tabular-nums">
                {total > 0 ?
                  (
                    <>
                      <span>{accepted.toLocaleString()} accepted</span>
                      <span className={lost ? "text-danger" : ""}>{lost.toLocaleString()} lost</span>
                    </>
                  ) :
                  "No attempts"}
              </div>
            </article>
          )
        })}
      </div>
    </section>
  )
}
