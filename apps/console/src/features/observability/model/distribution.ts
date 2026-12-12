import { type Entry, state } from "../../../lib/records.ts"

/**
 * Use inclusive millisecond bounds so the latest record stays in the last bucket.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export function distribution(rows: ReadonlyArray<Entry>) {
  const samples = rows.filter((row) => typeof row.at === "number")
  if (!samples.length) return null

  const times = samples.map((row) => Number(row.at))
  const first = Math.min(...times)
  const last = Math.max(...times)
  const width = Math.max(1, Math.ceil((last - first + 1) / 36))
  const buckets = Array.from({ length: Math.ceil((last - first + 1) / width) }, (_, index) => ({
    start: first + width * index,
    count: 0,
    errors: 0,
    slowest: 0
  }))
  const durations: Array<number> = []
  for (const row of samples) {
    const bucket = buckets[Math.floor((Number(row.at) - first) / width)]!
    bucket.count++
    if (/error|fail|fatal|^2$/i.test(state(row))) bucket.errors++
    if (typeof row.durationMs === "number") {
      durations.push(row.durationMs)
      bucket.slowest = Math.max(bucket.slowest, row.durationMs)
    }
  }

  durations.sort((a, b) => a - b)
  const peak = Math.max(...buckets.map((bucket) => bucket.count))
  const errors = buckets.reduce((sum, bucket) => sum + bucket.errors, 0)
  return { samples, first, last, width, buckets, durations, peak, errors }
}
