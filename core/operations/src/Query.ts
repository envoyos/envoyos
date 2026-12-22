/**
 * Named windows for diagnostic reads.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type * as Telemetry from "@envoyos/protocol/Telemetry"
import { Clock, Effect } from "effect"

/**
 * Clamp all diagnostic reads to named windows ending at the local clock.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const interval = Effect.fnUntraced(function*(window: typeof Telemetry.TimeWindow.Type = "15m") {
  const to = yield* Clock.currentTimeMillis
  const duration = { "5m": 300000, "15m": 900000, "1h": 3600000, "6h": 21600000, "24h": 86400000 }[window]
  const from = Math.max(0, to - duration)

  return { from, to }
})
