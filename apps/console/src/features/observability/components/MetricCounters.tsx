/**
 * Counter rows on the metrics and app dashboards.
 * @stability unstable
 * @since 0.0.1
 */
import { useFormat } from "@envoyos/ui/format-provider"
import { Status } from "@envoyos/ui/status"

import { StatusValue } from "../../../components/Status.tsx"
import { display } from "../../../lib/displayValue.ts"
import { measurement, metricLabel, type Reading } from "../model/measurements.ts"

/**
 * One labelled value. `null` shows as a dash.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function MetricReading({ name, value }: { name: string; value: string | null }) {
  return (
    <div className="grid min-w-0 gap-1 wrap-anywhere">
      <span className="text-xs text-fg-muted">{name}</span>
      <strong className="text-lg font-medium tracking-tight tabular-nums">{value ?? "—"}</strong>
    </div>
  )
}

/**
 * The mark of a reading the provider has no value for yet, as on a new install. It is not a failure.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function NotReported() {
  return <Status kind="neutral">Not reported yet</Status>
}

/**
 * A row of counters. Workspace readings carry metric keys, so they get a label and unit; `sampled` readings already
 * carry their display name. Each name in `unavailable` shows as a counter whose source failed. Staleness shows once
 * on the page, not per counter.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function MetricCounters({ readings, sampled = false, truncated = false, unavailable = [] }: {
  readings: ReadonlyArray<Reading>
  sampled?: boolean
  truncated?: boolean
  unavailable?: ReadonlyArray<string>
}) {
  const format = useFormat()
  if (!readings.length && !unavailable.length) return null

  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,7.5rem),1fr))] gap-x-4 gap-y-3 rounded-xl border border-hairline bg-panel/40 px-4 py-3">
      {readings.map((row) => {
        const label = sampled ? row.name : metricLabel(row.name)
        const value = row.value === null
          ? null
          : row.unit === "ms"
          ? display("durationMs", row.value, format)
          : sampled
          ? display("", row.value, format)
          : measurement(row.name, row.value, format)

        return (
          <div key={row.name + (row.operation ?? "")} className="min-w-0" title={row.operation}>
            {row.freshness === "unavailable"
              ? (
                <>
                  <p className="mb-1 text-xs text-fg-muted">{label}</p>
                  <NotReported />
                </>
              )
              : <MetricReading name={label} value={value} />}
            {sampled && truncated && row.unit !== "ms" && row.freshness !== "unavailable" && (
              <small className="text-fg-muted">From the newest records</small>
            )}
          </div>
        )
      })}
      {unavailable.map((name) => (
        <div key={name} className="min-w-0">
          <p className="mb-1 text-xs text-fg-muted">{name}</p>
          <StatusValue name="Unavailable" />
        </div>
      ))}
    </div>
  )
}
