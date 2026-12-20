/**
 * Encode cumulative EnvoyOS instruments. Runtime libraries may register unrelated or sensitive metrics.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Clock, Effect, Metric } from "effect"

import { attributes, fields, references } from "../Attributes.ts"

/**
 * Snapshot counters, gauges and histograms with bounded operational labels. `reserve` receives each data point's
 * instrument name and returns how many of them may export.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const snapshot = Effect.fnUntraced(function*(
  startTimeUnixNano: string,
  reserve?: (count: number, name: string) => number
) {
  const timeUnixNano = String(yield* Clock.currentTimeNanos)
  const rows = yield* Metric.snapshot
  const metrics = new Map<string, { name: string; points: Array<object>; type: string; cumulative: boolean }>()

  for (const row of rows) {
    if (!/^platform_[a-z0-9_]{1,96}$/.test(row.id)) continue
    if (row.type !== "Counter" && row.type !== "Gauge" && row.type !== "Histogram") continue

    if (reserve && !reserve(1, row.id)) continue

    const labels = fields(Object.entries(row.attributes ?? {}))

    delete labels["browser.trace_id"]
    delete labels.traceId
    for (const key of references) delete labels[key]

    const point = { startTimeUnixNano, timeUnixNano, attributes: attributes(labels) }
    let metric = metrics.get(row.id)

    if (!metric) {
      metric = {
        name: row.id,
        points: [],
        type: row.type === "Counter" ? "sum" : row.type.toLowerCase(),
        cumulative: row.type === "Counter"
      }
      metrics.set(row.id, metric)
    }

    if (row.type === "Histogram") {
      const { count, sum, buckets } = row.state
      const explicitBounds: Array<number> = []
      const bucketCounts: Array<string> = []
      let previous = 0

      for (const [boundary, cumulative] of buckets) {
        if (!Number.isFinite(boundary)) break

        explicitBounds.push(boundary)
        bucketCounts.push(String(cumulative - previous))
        previous = cumulative
      }

      bucketCounts.push(String(count - previous))
      metric.points.push({ ...point, count: String(count), sum, bucketCounts, explicitBounds })
    } else {
      const value = Number(row.type === "Counter" ? row.state.count : row.state.value)

      if (Number.isFinite(value)) metric.points.push({ ...point, asDouble: value })
    }
  }

  return {
    count: Array.from(metrics.values()).reduce((total, metric) => total + metric.points.length, 0),
    metrics: Array.from(metrics.values(), ({ name, points, type, cumulative }) => ({
      name,
      [type]: {
        dataPoints: points,
        ...type === "gauge" ? {} : { aggregationTemporality: 2 },
        ...type === "sum" ? { isMonotonic: cumulative } : {}
      }
    }))
  }
})
