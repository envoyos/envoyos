/**
 * Time series for the bounded records returned by the operator queries.
 * @stability unstable
 * @since 0.0.1
 */
import type { Signal, Signals } from "./signal.ts"
import type { ChartWindow } from "./window.ts"

/**
 * One chart. Each time starts a bucket of `width` milliseconds. A missing duration is `null`, distinct from zero, and
 * a bucket without records counts zero. `total` is the series over the whole window. `truncated` marks a chart drawn
 * from a capped read, so `count` is the newest samples rather than a total. A chart with no samples has `count: 0`.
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
  readonly width: number
  readonly series: ReadonlyArray<{
    readonly name: string
    readonly values: ReadonlyArray<number | null>
    readonly total: number | null
  }>
}

const bucketCount = 30

/**
 * The duration that `share` of the records stay under, or `null` when none has a duration.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export function percentile(records: ReadonlyArray<Signal>, share: number): number | null {
  const values = records.flatMap((row) => row.durationMs === null ? [] : [row.durationMs]).sort((a, b) => a - b)

  return values[Math.ceil(values.length * share) - 1] ?? null
}

function counts(buckets: ReadonlyArray<ReadonlyArray<Signal>>, field: "outcome" | "app" | "operation") {
  const label = (row: Signal) => row[field] ?? "Unknown"
  const totals = new Map<string, number>()

  for (const row of buckets.flat()) totals.set(label(row), (totals.get(label(row)) ?? 0) + 1)

  const names = [...totals.keys()].sort((left, right) => (totals.get(right) ?? 0) - (totals.get(left) ?? 0))
  const visible = names.length > 5 ? names.slice(0, 4) : names
  const count = (name: string, belongs: (row: Signal) => boolean) => {
    const values = buckets.map((items) => items.filter(belongs).length)

    return { name, values, total: values.reduce((sum, value) => sum + value, 0) }
  }

  return [
    ...visible.map((name) => count(name, (row) => label(row) === name)),
    ...visible.length < names.length ? [count("Other", (row) => !visible.includes(label(row)))] : []
  ]
}

/**
 * Split records into 30 equal buckets over the window. A capped read cannot say what happened before its oldest
 * record, so its buckets start there. Returns `undefined` without records.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export function intervals({ rows, truncated }: Signals, window: ChartWindow) {
  const samples = rows.filter((row) => row.at > 0)
  if (!samples.length) return undefined

  const observed = samples.map((row) => row.at)
  const oldest = Math.min(...observed)
  const first = truncated ? oldest : Math.min(oldest, window.from)
  const width = Math.ceil((Math.max(...observed, window.to) - first + 1) / bucketCount)
  const buckets = Array.from({ length: bucketCount }, (): Array<Signal> => [])

  for (const row of samples) buckets[Math.floor((row.at - first) / width)].push(row)

  return { buckets, samples, width, times: buckets.map((_, index) => first + index * width) }
}

const percentiles = [["Typical", .5], ["Slowest 5%", .95], ["Slowest 1%", .99]] as const

function charts(signals: Signals, unit: "traces" | "logs", window: ChartWindow): ReadonlyArray<MetricChart> {
  const range = intervals(signals, window)
  if (!range) return []

  const { samples, buckets, times, width } = range
  const base = { times, width, count: samples.length, truncated: signals.truncated, unit }

  if (unit === "logs") {
    return [
      { ...base, name: "Logs by severity", series: counts(buckets, "outcome") },
      { ...base, name: "Logs by application", series: counts(buckets, "app") }
    ]
  }

  const timed = samples.filter((row) => row.durationMs !== null).length
  const duration: MetricChart = {
    ...base,
    name: "Trace duration",
    unit: "ms",
    count: timed,
    series: percentiles.map(([name, share]) => ({
      name,
      values: buckets.map((items) => percentile(items, share)),
      total: percentile(samples, share)
    }))
  }

  return [
    ...timed ? [duration] : [],
    { ...base, name: "Traces by outcome", series: counts(buckets, "outcome") },
    { ...base, name: "Traces by application", series: counts(buckets, "app") },
    { ...base, name: "Traces by operation", series: counts(buckets, "operation") }
  ]
}

/**
 * The charts of the sampled traces and logs over the window. A signal without records has no chart.
 * @stability unstable
 * @category presentation
 * @since 0.0.1
 */
export function metricCharts(traces: Signals, logs: Signals, window: ChartWindow): ReadonlyArray<MetricChart> {
  return [...charts(traces, "traces", window), ...charts(logs, "logs", window)]
}
