/**
 * Exhaustive route ownership for Console queries.
 * @stability unstable
 * @since 0.0.1
 */
import { Effect } from "effect"

import { accessQueries } from "../features/access/atoms/access.ts"
import { inboxQueries } from "../features/activity/atoms/inbox.ts"
import { connectionsQueries } from "../features/connections/atoms/connections.ts"
import { recoveryStatusAtom } from "../features/data/atoms/recovery.ts"
import { executionQueries } from "../features/execution/atoms/execution.ts"
import { homeQueries } from "../features/home/atoms/overview.ts"
import { intelligenceQueries } from "../features/intelligence/atoms/intelligence.ts"
import { telemetryQueries } from "../features/observability/atoms/telemetry.ts"
import { platformQueries } from "../features/platform/atoms/platform.ts"
import { infrastructureAtom } from "../features/settings/atoms/services.ts"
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
  // The data routes read their own atoms. The overview still reads the backup readings through this page.
  storage: () => Effect.succeed([]),
  uploads: () => Effect.succeed([]),
  cache: () => Effect.succeed([]),
  search: () => Effect.succeed([]),
  retention: () => Effect.succeed([]),
  backups: (_view, get) =>
    get.result(recoveryStatusAtom).pipe(
      Effect.map((summary) => Object.entries(summary).map(([name, value]) => ({ name, value, section: "Recovery" })))
    ),
  ...accessQueries,
  ...inboxQueries,
  // The settings routes read their own atoms and own their states.
  updates: () => Effect.succeed([]),
  settings: () => Effect.succeed([]),
  // Home's setup checklist still reads the services page.
  services: (_view, get) => get.result(infrastructureAtom),
  notifications: () => Effect.succeed([]),
  ...homeQueries,
  ...platformQueries,
  ...telemetryQueries
}
