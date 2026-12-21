/**
 * Export evidence remains readable when a collector or remote query fails.
 * @stability unstable
 * @since 0.0.1
 */
import { LocalHistory } from "@envoyos/telemetry/Local"
import { TelemetryConfig } from "@envoyos/telemetry/TelemetryConfig"
import { Effect, Option } from "effect"

import { snapshot } from "./Process.ts"
import { interval } from "./Query.ts"

/**
 * Read local delivery counters independently of provider credentials.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const deliveryHealth = Effect.fnUntraced(function*(period: Parameters<typeof interval>[0]) {
  const config = yield* TelemetryConfig
  const mode = config.provider
  const errors = config.errors.provider
  const { from, to } = yield* interval(period)
  const history = yield* Effect.serviceOption(LocalHistory)
  const reports = yield* snapshot("errors", [])
  const exports = yield* snapshot("telemetry", [])

  return {
    provider: mode,
    errors,
    since: exports.from,
    counts: {
      ...exports.values,
      ...Object.fromEntries(Object.entries(reports.values).map(([key, value]) => ["errors_" + key, value]))
    },
    faults: errors === "internal" && Option.isSome(history)
      ? history.value.faults(from, to)
      : []
  }
})
