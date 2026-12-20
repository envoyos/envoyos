/**
 * Exhaustive route ownership for Console queries.
 * @stability unstable
 * @since 0.0.1
 */
import { accessQueries } from "../features/access/atoms/access.ts"
import { inboxQueries } from "../features/activity/atoms/inbox.ts"
import { connectionsQueries } from "../features/connections/atoms/connections.ts"
import { inventoryQueries } from "../features/data/atoms/inventory.ts"
import { retentionQueries } from "../features/data/atoms/retention.ts"
import { executionQueries } from "../features/execution/atoms/execution.ts"
import { homeQueries } from "../features/home/atoms/overview.ts"
import { intelligenceQueries } from "../features/intelligence/atoms/intelligence.ts"
import { telemetryQueries } from "../features/observability/atoms/telemetry.ts"
import { platformQueries } from "../features/platform/atoms/platform.ts"
import { updates } from "../features/settings/atoms/installation.ts"
import { settingsQueries } from "../features/settings/atoms/settings.ts"
import type { Page } from "../features/shell/model/pages.ts"
import type { Projection } from "./context.ts"

/**
 * Each domain owns its endpoint projections.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const queries: Record<Page, Projection> = {
  ...connectionsQueries,
  ...executionQueries,
  ...intelligenceQueries,
  ...inventoryQueries,
  ...retentionQueries,
  ...accessQueries,
  ...inboxQueries,
  updates,
  ...settingsQueries,
  ...homeQueries,
  ...platformQueries,
  ...telemetryQueries
}
