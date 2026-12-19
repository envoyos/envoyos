/**
 * Switch from workspace health to one or more apps without changing the time window.
 * @stability unstable
 * @since 0.0.1
 */
import { delivery } from "@envoyos/protocol/Telemetry"
import { AppLabel } from "@envoyos/react-host/AppLabel"
import { IdentityMark } from "@envoyos/react-host/IdentityMark"
import { ArrowUpRightIcon } from "@envoyos/ui/icons"
import { Schema } from "effect"

import { StatusValue } from "../../../components/Status.tsx"
import { useInstalledApps } from "../../../hooks/useInstalledApps.ts"
import { useScreen } from "../../../hooks/useScreen.ts"
import { measurementScope } from "../../../lib/measurements.ts"
import { display, type Entry, humanize, keyOf, title } from "../../../lib/records.ts"
import { MetricGrid } from "../components/MetricPlot.tsx"
import type { MetricChart } from "../model/metrics.ts"

/** @stability unstable */
export function MetricsScreen() {
  const { rows, view, href, operator } = useScreen()
  const { applications } = useInstalledApps(operator)
  const options = new Set([
    "",
    "system",
    ...(applications._tag === "Success" ? applications.value.map(keyOf) : []),
    ...view.app?.split(",") ?? []
  ])

  const link = (app: string) => {
    const url = new URL(href("metrics"), location.origin)
    if (app) url.searchParams.set("app", app)
    else url.searchParams.delete("app")
    return url.pathname + url.search
  }

  const charts = rows.filter((row): row is MetricChart => Array.isArray(row.series) && row.section !== "Custom")
  const custom = rows.filter((row) => row.section === "Custom")
  const panels = custom.filter((row): row is MetricChart => Array.isArray(row.series))
  const health = rows.find((row) => row.delivery)?.delivery
  const cards = rows.filter((row) =>
    !row.section && !row.delivery && row.name !== "total_seconds" && row.name !== "machines_busy" &&
    !Array.isArray(row.series)
  )
  const workers = cards.filter((row) => /^(workflows_|machines_|installed_jobs_|Worker capacity)/.test(title(row)))
  const traffic = cards.filter((row) => !workers.includes(row))
  const jobs = workers.find((row) => row.name === "installed_jobs_running")
  const capacity = workers.find((row) => row.name === "installed_jobs_capacity")
  const scopes = rows.filter((row) => row.section === "Traffic")
  const samples = rows.filter((row) => row.section === "Samples")
  const range = measurementScope(scopes[0] ?? traffic[0] ?? {}, view.since)

  return (
    <div className="grid min-w-0 gap-5 p-3 @min-[720px]:px-[22px] @min-[720px]:py-4">
      <nav aria-label="Dashboards" className="flex min-w-0 gap-1 overflow-x-auto border-b border-hairline pb-3">
        {[...options].map((app) => (
          <a
            key={app}
            href={link(app)}
            aria-current={app === (view.app ?? "") ? "page" : undefined}
            className="inline-flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-fg-muted hover:bg-hover aria-[current=page]:bg-selected aria-[current=page]:text-fg"
          >
            {app ? <AppLabel app={app} /> : (
              <>
                <IdentityMark app="home" size={16} />Workspace
              </>
            )}
          </a>
        ))}
      </nav>
      <section className="grid min-w-0 gap-3">
        <header className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <h2 className="text-sm font-semibold">
            {view.app === "system" ? "System traffic" : view.app ? "App traffic" : "Workspace traffic"}
          </h2>
          {range && <span className="text-xs text-fg-muted">{range}</span>}
          <div className="ml-auto flex gap-4 text-xs text-fg-muted">
            {(["logs", "traces", "errors"] as const).map((page) => (
              <a key={page} className="inline-flex items-center gap-1 hover:text-fg" href={href(page)}>
                {humanize(page)} <ArrowUpRightIcon size={13} />
              </a>
            ))}
          </div>
        </header>
        {scopes.map((row) => (
          <div
            key={String(row.app)}
            className="grid grid-cols-3 items-center gap-x-2 gap-y-2 @min-[500px]:grid-cols-4 rounded-xl border border-hairline bg-panel/40 px-4 py-3"
          >
            <span className="max-w-full truncate @max-[500px]:col-span-3">
              <AppLabel app={String(row.app)} />
            </span>
            {row.freshness === "unavailable" ?
              <StatusValue name="Unavailable" /> :
              typeof row.requests !== "number" ?
              <span className="col-span-3 text-xs text-fg-muted">No request totals</span> :
              (
                <>
                  <Reading name="Requests" value={row.requests} />
                  <Reading name="Server errors" value={row.errors} />
                  <Reading
                    name="Error rate"
                    value={typeof row.errors === "number" && row.requests > 0
                      ? measurement("Error ratio", "", 100 * row.errors / row.requests)
                      : null}
                  />
                </>
              )}
            {row.freshness === "stale" && <StatusValue name="Stale sample" />}
          </div>
        ))}
        <Counters rows={traffic} />
      </section>
      {view.app && custom.length > 0 && (
        <section className="grid gap-3 min-w-0" aria-label="App dashboard">
          <header className="flex flex-wrap items-center gap-3">
            <h2 className="text-sm font-semibold">
              <AppLabel app={view.app} />
            </h2>
            <span className="text-xs text-fg-muted">Sampled activity over the last {view.since}</span>
          </header>
          <Counters rows={custom.filter((row) => !row.series)} />
          <MetricGrid key={view.app} charts={panels} />
        </section>
      )}
      <section className="grid min-w-0 gap-3">
        <header className="flex flex-wrap gap-2 items-center justify-between">
          <h2 className="text-sm font-semibold">Sampled activity</h2>
          <span className="text-xs text-fg-muted">Last {view.since} in local time</span>
        </header>
        <Counters rows={samples} />
        <MetricGrid key={view.app} charts={charts} />
        {!charts.length && <p className="py-6 text-center text-fg-muted">No samples available for this time range.</p>}
      </section>
      {!!workers.length && (
        <section className="grid gap-3">
          <h2 className="text-sm font-semibold">Background jobs</h2>
          <Counters rows={workers.filter((row) => row !== jobs && row !== capacity)} />
          {typeof capacity?.value === "number" && capacity.value > 0 && typeof jobs?.value === "number" && (
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <span>App jobs</span>
              <div className="flex-1 min-w-12 bg-selected rounded-full h-1.5">
                <div
                  className="bg-accent-solid h-full rounded-full"
                  style={{ width: Math.min(100, jobs.value / capacity.value * 100) + "%" }}
                />
              </div>
              <span className="tabular-nums text-fg-muted">{jobs.value} of {capacity.value} slots in use</span>
              {(jobs.freshness === "stale" || capacity.freshness === "stale") && <StatusValue name="Stale sample" />}
            </div>
          )}
        </section>
      )}
      {Schema.is(delivery)(health) && <Delivery health={health} />}
    </div>
  )
}

function Reading({ name, value }: { name: string; value: unknown }) {
  return (
    <div className="grid min-w-0 gap-1 wrap-anywhere">
      <span className="text-xs text-fg-muted">{name}</span>
      <strong className="text-lg font-medium tracking-tight tabular-nums">
        {value == null ? "—" : display("", value)}
      </strong>
    </div>
  )
}

function Counters({ rows }: { rows: ReadonlyArray<Entry> }) {
  if (!rows.length) return null
  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,7.5rem),1fr))] gap-x-4 gap-y-3 rounded-xl border border-hairline bg-panel/40 px-4 py-3">
      {rows.map((row) => {
        const name = title(row)
        const label = row.section ? name : labels[name] ?? (name.includes(" ") ? name : humanize(name))
        const value = row.value == null
          ? null
          : row.unit === "ms"
          ? display("durationMs", row.value)
          : row.section
          ? display("", row.value)
          : measurement(name, "", row.value)
        return (
          <div
            key={keyOf(row)}
            className="min-w-0"
            title={typeof row.operation === "string" ? row.operation : undefined}
          >
            {row.freshness === "unavailable"
              ? (
                <>
                  <p className="mb-1 text-xs text-fg-muted">{label}</p>
                  <StatusValue name="Unavailable" />
                </>
              )
              : <Reading name={label} value={value} />}
            {row.freshness === "stale" && <StatusValue name="Stale sample" />}
          </div>
        )
      })}
    </div>
  )
}

const labels: Record<string, string> = {
  requests: "Requests",
  "Error ratio": "Error rate",
  Throughput: "Request rate",
  server_errors: "Server errors",
  p95_seconds: "95% finished within",
  workflows_queued: "Ready to run",
  workflows_oldest_seconds: "Oldest queued",
  machines_stale: "Stale workers",
  machines_utilization_percent: "Worker utilization",
  machines_slots: "Worker slots"
}

function measurement(name: string, key: string, val: unknown) {
  if (typeof val !== "number") return display(key, val)
  if (name === "p95_seconds") return display("durationMs", val * 1000)
  if (name.endsWith("_seconds")) return display(key, val) + " s"
  if (name === "Throughput") return display(key, val) + "/s"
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
        <h2 className="font-medium text-[13px]">Monitoring delivery</h2>
        <div className="flex flex-wrap gap-x-3 gap-y-1 text-fg-muted tabular-nums">
          <span>Redacted messages ({display("", counts.redacted_messages ?? 0)})</span>
          {!!counts.application_dropped && (
            <span className="text-warning-fg">Throttled app metrics ({display("", counts.application_dropped)})</span>
          )}
          <span>Since {display("at", since)}</span>
        </div>
      </header>
      <div
        className={"grid gap-4 p-4 " + (provider === "local"
          ? "items-center @min-[540px]:grid-cols-[1fr_2fr]"
          : "grid-cols-2 @min-[780px]:grid-cols-4")}
      >
        {provider === "local" && <p className="text-fg-muted">Logs, traces and metrics stay on this server.</p>}
        {signals.map((signal) => {
          const error = signal === "errors"
          const accepted = counts[error ? "errors_reported" : signal + "_exported"] ?? 0
          const lost = (counts[signal + "_dropped"] ?? 0) + (error ? counts.errors_rejected ?? 0 : 0)
          const total = accepted + lost
          return (
            <article key={signal}>
              <h3 className="flex flex-wrap justify-between gap-x-2 gap-y-1 font-medium">
                {signal === "metrics" ? "Metric points" : humanize(signal)}
                <span className="font-normal text-fg-muted">{humanize(error ? errors : provider)}</span>
              </h3>
              <div className="flex w-full my-2 h-1 overflow-hidden bg-selected rounded-full">
                {total > 0 && (
                  <>
                    <div className="bg-accent-solid" style={{ width: accepted / total * 100 + "%" }} />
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
