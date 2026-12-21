/**
 * The errors page as one typed model, built from the responses that loaded.
 * @stability unstable
 * @since 0.0.1
 */
import type { delivery as Delivery, panelSummary } from "@envoyos/protocol/Telemetry"

import type { Reading } from "./measurements.ts"
import type { Signal, Signals } from "./signal.ts"

/**
 * Error counters, internal reports and failed traces. `unavailable` names each source that failed to load.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface ErrorsPage {
  readonly summaries: ReadonlyArray<Reading>
  readonly reported: ReadonlyArray<Signal>
  readonly failures: Signals
  readonly unavailable: ReadonlyArray<"Error metrics" | "Error delivery" | "Failed traces">
}

/**
 * The responses behind the errors page. A source that failed is `undefined`.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface ErrorSources {
  readonly summary: typeof panelSummary.Type | undefined
  readonly delivery: typeof Delivery.Type | undefined
  readonly failures: Signals | undefined
}

/**
 * Build the errors page. A summary without values counts as unavailable. Reported faults come from the error delivery read and keep its provider as their source.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export function errorsPage({ summary, delivery, failures }: ErrorSources): ErrorsPage {
  return {
    summaries: summary
      ? Object.entries(summary.values).map(([name, value]) => ({
        name,
        value,
        scope: summary.scope,
        freshness: summary.freshness
      }))
      : [],
    reported: delivery?.faults.map((row, index) => ({ ...row, source: delivery.provider, id: "fault-" + index })) ??
      [],
    failures: failures ?? { rows: [], truncated: false },
    unavailable: [
      ...summary && Object.keys(summary.values).length ? [] : ["Error metrics" as const],
      ...delivery ? [] : ["Error delivery" as const],
      ...failures ? [] : ["Failed traces" as const]
    ]
  }
}
