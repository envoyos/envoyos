/**
 * Time series for the bounded records returned by the operator queries.
 * @stability unstable
 * @since 0.0.1
 */
import type { Signal, Signals } from "./signal.ts"

/**
 * Each timestamp starts a bucket. A missing latency is distinct from zero milliseconds. `truncated` marks a chart
 * drawn from a capped read, so `count` is the newest samples rather than a total.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface MetricChart {
  readonly name: string
  readonly unit: "ms" | "traces" | "logs"
  readonly count: number
  readonly truncated: boolean
  readonly times: ReadonlyArray<number>
  readonly series: ReadonlyArray<{ readonly name: string; readonly values: ReadonlyArray<number | null> }>
}

function counts(buckets: ReadonlyArray<ReadonlyArray<Signal>>, field: "outcome" | "app" | "operation") {
  const label = (row: Signal) => row[field] ?? "Unknown"
  const totals = new Map<string, number>()

  for (const row of buckets.flat()) totals.set(label(row), (totals.get(label(row)) ?? 0) + 1)

  const names = [...totals.keys()].sort((left, right) => (totals.get(right) ?? 0) - (totals.get(left) ?? 0))
  const visible = names.length > 5 ? names.slice(0, 4) : names
  const series = visible.map((name) => ({
    name,
    values: buckets.map((items) => items.length ? items.filter((row) => label(row) === name).length : null)
  }))

  if (visible.length < names.length) {
    series.push({
      name: "Other",
      values: buckets.map((items) => items.length ? items.filter((row) => !visible.includes(label(row))).length : null)
    })
  }

  return series
}

/**
 * Split records into at most 24 buckets over their observed range.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export function intervals(records: ReadonlyArray<Signal>) {
  const samples = records.filter((row) => row.at > 0)
  if (!samples.length) return undefined

  const times = samples.map((row) => row.at)
  const first = Math.min(...times)
  const span = Math.max(...times) - first + 1
  const width = Math.ceil(span / Math.min(24, Math.ceil(samples.length / 3)))
  const buckets = Array.from({ length: Math.ceil(span / width) }, (): Array<Signal> => [])

  for (const row of samples) buckets[Math.floor((row.at - first) / width)].push(row)

  return { buckets, samples, times: buckets.map((_, index) => first + index * width) }
}

function charts({ rows, truncated }: Signals, unit: "traces" | "logs"): Array<MetricChart> {
  const range = intervals(rows)
  if (!range) return []

  const { samples, buckets, times } = range
  const base = { times, count: samples.length, truncated, unit }

  if (unit === "logs") {
    return [
      { ...base, name: "Logs by severity", series: counts(buckets, "outcome") },
      { ...base, name: "Logs by application", series: counts(buckets, "app") }
    ]
  }

  const result: Array<MetricChart> = [
    { ...base, name: "Traces by outcome", series: counts(buckets, "outcome") },
    { ...base, name: "Traces by application", series: counts(buckets, "app") },
    { ...base, name: "Traces by operation", series: counts(buckets, "operation") }
  ]
  const durations = buckets.map((items) =>
    items.flatMap((row) => row.durationMs === null ? [] : [row.durationMs]).sort((a, b) => a - b)
  )
  const count = durations.reduce((total, values) => total + values.length, 0)

  if (count) {
    result.unshift({
      ...base,
      name: "Trace latency",
      unit: "ms",
      count,
      series: [50, 95, 99].map((percentile) => ({
        name: "P" + percentile,
        values: durations.map((values) => values[Math.ceil(values.length * percentile / 100) - 1] ?? null)
      }))
    })
  }

  return result
}

/**
 * Use each signal's observed range. A capped response cannot establish earlier traffic.
 * @stability unstable
 * @category presentation
 * @since 0.0.1
 */
export function metricCharts(traces: Signals, logs: Signals) {
  return [...charts(traces, "traces"), ...charts(logs, "logs")]
}
