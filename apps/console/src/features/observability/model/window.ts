/**
 * Telemetry time windows as words.
 * @stability unstable
 * @since 0.0.1
 */
import type { TimeWindow } from "@envoyos/protocol/Telemetry"

const labels: Record<typeof TimeWindow.Type, string> = {
  "5m": "the last 5 minutes",
  "15m": "the last 15 minutes",
  "1h": "the last hour",
  "6h": "the last 6 hours",
  "24h": "the last 24 hours"
}

const minute = 60_000

const lengths: Record<typeof TimeWindow.Type, number> = {
  "5m": 5 * minute,
  "15m": 15 * minute,
  "1h": 60 * minute,
  "6h": 360 * minute,
  "24h": 1440 * minute
}

/**
 * The start and end a chart covers, in milliseconds.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface ChartWindow {
  readonly from: number
  readonly to: number
}

/**
 * The window a `since` value selects, ending at `now`.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const chartWindow = (since: typeof TimeWindow.Type, now: number): ChartWindow => ({
  from: now - lengths[since],
  to: now
})

/**
 * The window a `since` value selects, written to end a sentence: "Samples from the last hour".
 * @stability unstable
 * @category presentation
 * @since 0.0.1
 */
export function windowLabel(since: typeof TimeWindow.Type): string {
  return labels[since]
}
