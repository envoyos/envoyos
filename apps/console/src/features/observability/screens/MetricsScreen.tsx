/**
 * Switch from workspace health to one or more apps without changing the time window.
 * @stability unstable
 * @since 0.0.1
 */
import { AppLabel } from "@envoyos/react-host/AppLabel"
import { IdentityMark } from "@envoyos/react-host/IdentityMark"
import { useAtomRefresh } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { Empty } from "@envoyos/ui/empty"
import { useFormat } from "@envoyos/ui/format-provider"
import { ActivityIcon, ChevronRightIcon } from "@envoyos/ui/icons"
import { Option } from "effect"
import { AsyncResult } from "effect/reactivity"
import type { ReactNode } from "react"

import { QueryState } from "../../../components/QueryState.tsx"
import { useInstalledApps } from "../../../hooks/useInstalledApps.ts"
import { useScreen } from "../../../hooks/useScreen.ts"
import { humanize } from "../../../lib/humanize.ts"
import { metricsAtom } from "../atoms/metrics.ts"
import { DeliveryHealth } from "../components/DeliveryHealth.tsx"
import { MetricCounters, MetricReading, NotReported, ReadingRow } from "../components/MetricCounters.tsx"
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
    <div className="grid min-w-0 gap-6 p-3 @min-[720px]:px-[22px] @min-[720px]:py-4">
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

function MetricSection({ actions, children, label, note, title }: {
  title: ReactNode
  label?: string
  note?: string
  actions?: ReactNode
  children: ReactNode
}) {
  return (
    <section aria-label={label} className="grid min-w-0 gap-3">
      <header className="flex min-h-7 flex-wrap items-center gap-x-3 gap-y-1">
        <h2 className="text-sm font-medium text-ink">{title}</h2>
        {note && <span className="text-xs text-fg-muted">{note}</span>}
        {actions && <div className="ml-auto flex gap-4 text-xs text-fg-muted">{actions}</div>}
      </header>
      {children}
    </section>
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
  const counted = scopes.filter((row) => row.requests !== undefined || row.freshness === "unavailable")
  const over = "Over " + windowLabel(view.since)
  const first = traffic[0] ?? scopes[0]
  // Counters the API keeps itself start over with it, so they name another time than the page's window.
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
      {(counted.length > 0 || traffic.length > 0 || missing.length > 0) && (
        <MetricSection title="Requests" note={range ?? over}>
          {counted.map((row) => (
            <ReadingRow key={row.app}>
              {counted.length > 1 && <MetricReading name="Application" value={<AppLabel app={row.app} />} />}
              {row.requests === undefined ? <MetricReading name="Requests" value={<NotReported />} /> : (
                <>
                  <MetricReading name="Requests" value={measurement("requests", row.requests, format)} />
                  <MetricReading
                    name="Server errors"
                    tone={row.errors ? "danger" : "plain"}
                    value={row.errors === undefined ? null : measurement("server_errors", row.errors, format)}
                  />
                  <MetricReading
                    name="Error rate"
                    value={row.errors !== undefined && row.requests > 0
                      ? measurement("Error ratio", 100 * row.errors / row.requests, format)
                      : null}
                  />
                </>
              )}
            </ReadingRow>
          ))}
          <MetricCounters readings={traffic} unavailable={missing} />
        </MetricSection>
      )}
      {view.app && (custom.length > 0 || panels.length > 0) && (
        <MetricSection label="App dashboard" title={<AppLabel app={view.app} />} note={over}>
          <MetricCounters readings={custom} sampled truncated={truncated} />
          <MetricGrid key={view.app} charts={panels} />
        </MetricSection>
      )}
      <MetricSection
        title="Activity"
        note={over}
        actions={(["logs", "traces", "errors"] as const).map((page) => (
          <a
            key={page}
            className="focus-ring inline-flex items-center gap-1 rounded-sm hover:text-fg"
            href={href(page)}
          >
            {humanize(page)} <ChevronRightIcon size={14} />
          </a>
        ))}
      >
        {charts.length > 0 ?
          (
            <>
              <MetricCounters readings={samples} sampled truncated={truncated} />
              <MetricGrid key={view.app} charts={charts} />
            </>
          ) :
          (
            <div className="rounded-xl border border-hairline">
              <Empty
                icon={<ActivityIcon />}
                title={"No data for " + windowLabel(view.since)}
                description="Charts appear here as your apps do work. A longer time range may show more."
              />
            </div>
          )}
      </MetricSection>
      {(workers.length > 0 || capacityMissing.length > 0) && (
        <MetricSection title="Background jobs">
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
                {format.number(jobs.value)} of {format.number(capacity.value)} in use
              </span>
            </div>
          )}
        </MetricSection>
      )}
      {delivery && <DeliveryHealth health={delivery} />}
    </>
  )
}
