/**
 * Switch from workspace health to one or more apps without changing the time window.
 * @stability unstable
 * @since 0.0.1
 */
import { AppLabel } from "@envoyos/react-host/AppLabel"
import { IdentityMark } from "@envoyos/react-host/IdentityMark"
import { useAtomRefresh } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { useFormat } from "@envoyos/ui/format-provider"
import { ChevronRightIcon } from "@envoyos/ui/icons"
import { Option } from "effect"
import { AsyncResult } from "effect/reactivity"

import { QueryState } from "../../../components/QueryState.tsx"
import { useInstalledApps } from "../../../hooks/useInstalledApps.ts"
import { useScreen } from "../../../hooks/useScreen.ts"
import { humanize } from "../../../lib/humanize.ts"
import { metricsAtom } from "../atoms/metrics.ts"
import { DeliveryHealth } from "../components/DeliveryHealth.tsx"
import { MetricCounters, MetricReading, NotReported } from "../components/MetricCounters.tsx"
import { MetricGrid } from "../components/MetricPlot.tsx"
import { ObservabilitySkeleton } from "../components/ObservabilitySkeleton.tsx"
import { measurement, measurementScope } from "../model/measurements.ts"
import type { MetricsPage } from "../model/metricsPage.ts"
import { windowLabel } from "../model/window.ts"

/**
 * The dashboard picker and the metrics of the selected scope.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function MetricsScreen() {
  const { view, href } = useScreen()
  // Registered apps report traffic too, so every app gets a dashboard, not only installed ones.
  const { applications } = useInstalledApps()
  const options = new Set([
    "",
    "system",
    ...Option.getOrElse(AsyncResult.value(applications), () => []).map(({ id }) => id),
    ...view.app?.split(",") ?? []
  ])

  const link = (app: string) => {
    const url = new URL(href("metrics"), location.origin)
    if (app) url.searchParams.set("app", app)
    else url.searchParams.delete("app")
    return url.pathname + url.search
  }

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
      <QueryState atom={metricsAtom(view.since, view.app)} name="metrics" pending={<ObservabilitySkeleton />}>
        {(metrics) => <Metrics metrics={metrics} />}
      </QueryState>
    </div>
  )
}

function Metrics({ metrics }: { metrics: MetricsPage }) {
  const format = useFormat()
  const { view, href } = useScreen()
  const refresh = useAtomRefresh(metricsAtom(view.since, view.app))
  const { scopes, traffic, workers, samples, custom, panels, charts, delivery, truncated } = metrics
  const capacityMissing = metrics.unavailable.filter((name) => name === "Worker capacity")
  const missing = metrics.unavailable.filter((name) => name !== "Worker capacity")
  const jobs = workers.find((row) => row.name === "installed_jobs_running")
  const capacity = workers.find((row) => row.name === "installed_jobs_capacity")
  const first = scopes[0] ?? traffic[0]
  const range = first && measurementScope(first, view.since)

  return (
    <>
      {metrics.stale && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-hairline bg-panel/40 px-4 py-2 text-xs text-fg-muted"
        >
          {metrics.sampledAt === undefined
            ? "Some readings may be out of date."
            : "Updated " + format.ago(metrics.sampledAt, Date.now())}
          <Button size="sm" variant="secondary" onClick={refresh}>Refresh</Button>
        </div>
      )}
      <section className="grid min-w-0 gap-3">
        <header className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <h2 className="text-sm font-semibold">
            {view.app === "system" ? "System traffic" : view.app ? "App traffic" : "Workspace traffic"}
          </h2>
          {range && <span className="text-xs text-fg-muted">{range}</span>}
          <div className="ml-auto flex gap-4 text-xs text-fg-muted">
            {(["logs", "traces", "errors"] as const).map((page) => (
              <a key={page} className="inline-flex items-center gap-1 hover:text-fg" href={href(page)}>
                {humanize(page)} <ChevronRightIcon size={13} />
              </a>
            ))}
          </div>
        </header>
        {scopes.map((row) => (
          <div
            key={row.app}
            className="grid grid-cols-3 items-center gap-x-2 gap-y-2 @min-[500px]:grid-cols-4 rounded-xl border border-hairline bg-panel/40 px-4 py-3"
          >
            <span className="max-w-full truncate @max-[500px]:col-span-3">
              <AppLabel app={row.app} />
            </span>
            {row.freshness === "unavailable" ?
              <NotReported /> :
              row.requests === undefined ?
              <span className="col-span-3 text-xs text-fg-muted">No request totals</span> :
              (
                <>
                  <MetricReading name="Requests" value={measurement("requests", row.requests, format)} />
                  <MetricReading
                    name="Server errors"
                    value={measurement("server_errors", row.errors ?? null, format)}
                  />
                  <MetricReading
                    name="Error rate"
                    value={row.errors !== undefined && row.requests > 0
                      ? measurement("Error ratio", 100 * row.errors / row.requests, format)
                      : null}
                  />
                </>
              )}
          </div>
        ))}
        <MetricCounters readings={traffic} unavailable={missing} />
      </section>
      {view.app && (custom.length > 0 || panels.length > 0) && (
        <section className="grid gap-3 min-w-0" aria-label="App dashboard">
          <header className="flex flex-wrap items-center gap-3">
            <h2 className="text-sm font-semibold">
              <AppLabel app={view.app} />
            </h2>
            <span className="text-xs text-fg-muted">Sampled activity over {windowLabel(view.since)}</span>
          </header>
          <MetricCounters readings={custom} sampled truncated={truncated} />
          <MetricGrid key={view.app} charts={panels} />
        </section>
      )}
      <section className="grid min-w-0 gap-3">
        <header className="flex flex-wrap gap-2 items-center justify-between">
          <h2 className="text-sm font-semibold">Sampled activity</h2>
          <span className="text-xs text-fg-muted">Over {windowLabel(view.since)}</span>
        </header>
        <MetricCounters readings={samples} sampled truncated={truncated} />
        <MetricGrid key={view.app} charts={charts} />
        {!charts.length && <p className="py-6 text-center text-fg-muted">No samples available for this time range.</p>}
      </section>
      {(workers.length > 0 || capacityMissing.length > 0) && (
        <section className="grid gap-3">
          <h2 className="text-sm font-semibold">Background jobs</h2>
          <MetricCounters
            readings={workers.filter((row) => row !== jobs && row !== capacity)}
            unavailable={capacityMissing}
          />
          {!!capacity?.value && jobs?.value != null && (
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <span>App jobs</span>
              <div className="flex-1 min-w-12 bg-selected rounded-full h-1.5">
                <div
                  className="bg-accent-solid h-full rounded-full"
                  style={{ width: Math.min(100, jobs.value / capacity.value * 100) + "%" }}
                />
              </div>
              <span className="tabular-nums text-fg-muted">
                {format.number(jobs.value)} of {format.number(capacity.value)} slots in use
              </span>
            </div>
          )}
        </section>
      )}
      {delivery && <DeliveryHealth health={delivery} />}
    </>
  )
}
