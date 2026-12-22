/**
 * The observability slice: telemetry readings, logs, traces, errors and delivery. The shell reads the overview
 * readings; domain C fills the rest.
 * @stability unstable
 * @since 0.0.1
 */
import type { panelSummary } from "@envoyos/protocol/Telemetry"

import type { Cast } from "../cast.ts"

/**
 * The observability slice. `readings` holds one current summary per panel; a panel left out answers `unavailable`.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface ObservabilitySlice {
  readonly readings: ReadonlyArray<typeof panelSummary.Type>
}

const hour = 3_600_000

// The overview cards' headline values in a household that has run for a while.
const overview = [
  ["health", { p95_ms: 84 }],
  ["infrastructure", { memory_used_gb: 3.7 }],
  ["database", { database_size_bytes: 13_228_575, database_connections: 8, database_connection_limit: 100 }],
  ["workflows", { waiting: 1 }],
  ["storage", { stored_gb: 12.4 }],
  ["errors", { requests: 3 }]
] as const

/**
 * Build the observability slice from the cast and the tab's `now`. A fresh install has nothing to read yet.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const observability = (cast: Cast, now: number): ObservabilitySlice => ({
  readings: cast.platform.setupComplete
    ? overview.map(([panel, values]) => ({
      panel,
      scope: "installation",
      from: now - hour,
      to: now,
      freshness: "current",
      collectedAt: now - 15_000,
      values
    }))
    : []
})
