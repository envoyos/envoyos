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

/**
 * The window a `since` value selects, written to end a sentence: "Samples from the last hour".
 * @stability unstable
 * @category presentation
 * @since 0.0.1
 */
export function windowLabel(since: typeof TimeWindow.Type): string {
  return labels[since]
}
