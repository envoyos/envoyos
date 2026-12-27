/**
 * Host and process resource readings.
 * @stability unstable
 * @since 0.0.1
 */
import { useFormat } from "@envoyos/ui/format-provider"
import { IllustrationCompute } from "@envoyos/ui/illustrations/infrastructure"
import type { ReactNode } from "react"

import { MetricTrend } from "../../../components/MetricTrend.tsx"
import { QueryState } from "../../../components/QueryState.tsx"
import { SampleStatus } from "../../../components/RecordLinks.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import type { View } from "../../../lib/routeView.ts"
import { measurementName, measurementScope, measurementValue } from "../../observability/model/measurements.ts"
import { infrastructureAtom } from "../atoms/infrastructure.ts"
import { HostNotices } from "../components/HostNotices.tsx"
import { InfrastructureSkeleton } from "../components/InfrastructureSkeleton.tsx"
import { ServerApps } from "../components/ServerApps.tsx"
import { ServerCapacity } from "../components/ServerCapacity.tsx"
import { ServerInternals } from "../components/ServerInternals.tsx"
import { useHostRequests } from "../hooks/useHostRequests.ts"
import type { ResourceReading } from "../model/resourceReading.ts"

const metricLabels = new Map([
  ["database_size_bytes", "Database size"],
  ["P95 (ms)", "Response time"],
  ["Used (GB)", "Memory used"],
  ["Waiting", "Queued jobs"],
  ["Requests", "Request errors"]
])

/**
 * One card per resource measurement in the selected time range.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function InfrastructureScreen() {
  const { view } = useScreen()

  return (
    <QueryState
      atom={infrastructureAtom(view.since)}
      name="resource readings"
      pending={<InfrastructureSkeleton />}
    >
      {(rows) => (
        <Server>
          <Readings rows={rows} since={view.since} />
        </Server>
      )}
    </QueryState>
  )
}

function Server({ children }: { children: ReactNode }) {
  const requests = useHostRequests()
  const { host, send, disabled } = requests
  const diagnostics = host?.diagnostics

  return (
    <div className="mx-auto grid max-w-6xl gap-6 px-3 pt-3 pb-16 @min-[720px]:px-[22px] @min-[720px]:pt-[22px]">
      {host && <HostNotices requests={requests} />}
      {diagnostics && <ServerCapacity diagnostics={diagnostics} />}
      {host && diagnostics && <ServerApps host={host} diagnostics={diagnostics} send={send} disabled={disabled} />}
      {children}
      {diagnostics && <ServerInternals diagnostics={diagnostics} />}
    </div>
  )
}

function Readings({ rows, since }: { rows: ReadonlyArray<ResourceReading>; since: View["since"] }) {
  const format = useFormat()
  if (!rows.length) {
    return (
      <section className="grid min-h-[45vh] place-content-center justify-items-center gap-3">
        <IllustrationCompute />
        <h2>No readings yet</h2>
        <p className="max-w-xs px-4 text-center text-xs text-fg-muted">
          They arrive a minute or two after the server starts.
        </p>
      </section>
    )
  }

  return (
    <section
      aria-label="Resource metrics"
      className="grid gap-3 @min-[510px]:grid-cols-2 @min-[820px]:grid-cols-3"
    >
      {rows.map((row) => {
        const values = Object.entries(row.values ?? {})
        const [key, value] = values[0] ?? [row.name, row.value]
        const label = metricLabels.get(key) ?? measurementName(row.name)
        const unit = key.match(/\(([^)]+)\)$/)?.[1]
        const amount = measurementValue(key, value, format) + (unit ? " " + unit : "")
        const unavailable = row.freshness === "unavailable"
        const details = [
          measurementScope(row, since),
          ...unavailable
            ? []
            : values.slice(1).map(([name, reading]) =>
              measurementName(name) + " " + measurementValue(name, reading, format)
            )
        ].filter(Boolean).join(". ")

        return (
          <article key={row.name} className="flex min-w-0 flex-col rounded-xl border border-hairline bg-panel/40 p-4">
            <header className="flex items-center justify-between gap-2">
              <h2 className="min-w-0 wrap-anywhere text-xs font-medium text-fg-muted">{label}</h2>
              <SampleStatus row={row} details={details} />
            </header>
            <strong className="mt-1 mb-auto wrap-anywhere text-xl font-medium tracking-tight tabular-nums">
              {unavailable ? "—" : amount}
            </strong>
            <MetricTrend row={row} since={since} />
          </article>
        )
      })}
    </section>
  )
}
