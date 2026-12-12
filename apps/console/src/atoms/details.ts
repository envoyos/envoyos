/**
 * Related records for the inspector.
 * @stability unstable
 * @since 0.0.1
 */
import { Effect } from "effect"

import type { Page } from "../features/shell/model/pages.ts"
import { connectionsDetails } from "./connections.ts"
import type { Projection } from "./context.ts"
import { executionDetails } from "./execution.ts"
import { intelligenceDetails } from "./intelligence.ts"
import { incidentNotes } from "./telemetry.ts"

const details: Partial<Record<Page, Projection>> = {
  alerts: incidentNotes,
  incidents: incidentNotes,
  ...executionDetails,
  ...connectionsDetails,
  ...intelligenceDetails
}

/**
 * Pages without related records need no second request.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const inspect: Projection = (view, get) => details[view.page]?.(view, get) ?? Effect.succeed([])
