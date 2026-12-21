/**
 * HTTP request summaries for the deployment's log policy.
 * @since 0.1.0
 */
import { Effect } from "effect"

import { TelemetryConfig } from "./TelemetryConfig.ts"

/**
 * Select summaries independently of metrics, trace sampling and exception reports.
 * @category configuration
 * @stability unstable
 * @since 0.1.0
 */
export const httpLog = Effect.gen(function*() {
  const { mode, slowMs } = (yield* TelemetryConfig).http

  return (status: number, durationMs: number) => {
    if (mode === "off") return Effect.void
    if (status >= 500) return Effect.logError("http")
    if (status >= 400 || (mode !== "failures" && durationMs >= slowMs)) return Effect.logWarning("http")
    return mode === "all" ? Effect.logInfo("http") : Effect.void
  }
})
