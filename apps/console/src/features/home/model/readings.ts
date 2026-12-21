/**
 * The overview cards and the readings they show.
 * @stability unstable
 * @since 0.0.1
 */
import type { panelSummary } from "@envoyos/protocol/Telemetry"
import { Schema } from "effect"

/**
 * The panels the overview shows, in card order.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const overviewPanels = ["health", "infrastructure", "database", "workflows", "storage", "errors"] as const

/**
 * One of the overview panels.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const OverviewPanel = Schema.Literals(overviewPanels)

/**
 * One card's reading. Preview supplies a fixed trend in `readings`.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Reading =
  | (Partial<typeof panelSummary.Type> & {
    readonly freshness: typeof panelSummary.Type["freshness"]
    readonly readings?: ReadonlyArray<number>
  })
  | { readonly freshness: "unavailable" }

/**
 * The readings by panel. A panel the server did not return is missing.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Readings = { readonly [Panel in typeof overviewPanels[number]]?: Reading }

const labels = {
  health: "System health",
  infrastructure: "Resources",
  database: "PostgreSQL",
  workflows: "Workflows",
  storage: "Storage",
  errors: "Errors"
} satisfies Record<typeof overviewPanels[number], string>

/**
 * The card title of a panel.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export function panelLabel(panel: typeof overviewPanels[number]) {
  return labels[panel]
}

const secondary: Partial<Record<typeof overviewPanels[number], string>> = {
  workflows: "installed_jobs_running",
  storage: "storage_bytes"
}

/**
 * The measurements a card lists: the database size alone, the first value and one named secondary for workflows
 * and storage, and the first three otherwise.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export function cardValues(panel: typeof overviewPanels[number], values: Readonly<Record<string, number>>) {
  const entries = Object.entries(values)
  const second = secondary[panel]

  if (panel === "database") return entries.filter(([key]) => key === "database_size_bytes")
  if (second) return entries.filter(([key], index) => index === 0 || key === second)

  return entries.slice(0, 3)
}
