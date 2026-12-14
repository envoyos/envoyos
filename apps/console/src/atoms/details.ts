/**
 * Related records for the inspector.
 * @stability unstable
 * @since 0.0.1
 */
import { Effect } from "effect"

import { deliveryHistory } from "../features/activity/atoms/inbox.ts"
import { connectionsDetails } from "../features/connections/atoms/connections.ts"
import { executionDetails } from "../features/execution/atoms/execution.ts"
import { intelligenceDetails } from "../features/intelligence/atoms/intelligence.ts"
import { incidentNotes } from "../features/observability/atoms/telemetry.ts"
import { machineAttempts } from "../features/platform/atoms/platform.ts"
import { applicationWorkloads } from "../features/platform/atoms/workloads.ts"
import type { Page } from "../features/shell/model/pages.ts"
import type { Projection } from "./context.ts"

const details: Partial<Record<Page, Projection>> = {
  inbox: deliveryHistory,
  applications: applicationWorkloads,
  machines: machineAttempts,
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
