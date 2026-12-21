/**
 * Exhaustive route ownership for Console queries.
 * @stability unstable
 * @since 0.0.1
 */
import { Effect } from "effect"

import { connectionsQueries } from "../features/connections/atoms/pageQueries.ts"
import { recoveryStatusAtom } from "../features/data/atoms/recovery.ts"
import { costsAtom } from "../features/intelligence/atoms/usage.ts"
import { telemetryQueries } from "../features/observability/atoms/telemetry.ts"
import { platformQueries } from "../features/platform/atoms/platform.ts"
import { infrastructureAtom } from "../features/settings/atoms/services.ts"
import type { Page } from "../features/shell/model/pages.ts"

import type { Projection } from "./context.ts"

const owned: Projection = () => Effect.succeed([])

// Intelligence routes read their own atoms. The overview's spend reading still reads usage through this table.
const intelligenceQueries = {
  "providers": owned,
  "ai-access": owned,
  "models": owned,
  "budgets": owned,
  "agents": owned,
  "agent-runs": owned,
  "mcp": owned,
  "usage": (_view, get) => get.result(costsAtom(30))
} satisfies Record<string, Projection>

/**
 * Each domain owns its endpoint projections. A route that owns its reads has none.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const queries: Partial<Record<Page, Projection>> = {
  ...connectionsQueries,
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
  // The settings routes read their own atoms and own their states.
  updates: () => Effect.succeed([]),
  settings: () => Effect.succeed([]),
  // Home's setup checklist still reads the services page.
  services: (_view, get) => get.result(infrastructureAtom),
  notifications: () => Effect.succeed([]),
  ...platformQueries,
  ...telemetryQueries
}
