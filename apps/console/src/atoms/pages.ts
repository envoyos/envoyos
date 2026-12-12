/**
 * Exhaustive route ownership for Console queries.
 * @stability unstable
 * @since 0.0.1
 */
import type { Page } from "../features/shell/model/pages.ts"
import { connectionsQueries } from "./connections.ts"
import type { Projection } from "./context.ts"
import { executionQueries } from "./execution.ts"
import { intelligenceQueries } from "./intelligence.ts"
import { inventoryQueries } from "./inventory.ts"
import { overviewQueries } from "./overview.ts"
import { telemetryQueries } from "./telemetry.ts"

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
  ...overviewQueries,
  ...telemetryQueries
}
