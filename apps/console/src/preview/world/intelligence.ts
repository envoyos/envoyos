/**
 * The intelligence slice: provider keys, models, budgets, spend, agents, MCP and roles. The shell reads the provider
 * keys and the cost rows; domain C fills the rest.
 * @stability unstable
 * @since 0.0.1
 */
import type { connection } from "@envoyos/protocol/ai/Connections"
import type { CostRow } from "@envoyos/protocol/AIBudgets"

import type { Cast } from "../cast.ts"

/**
 * The intelligence slice.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface IntelligenceSlice {
  readonly connections: ReadonlyArray<typeof connection.Type>
  readonly costs: ReadonlyArray<typeof CostRow.Type>
}

const day = 86_400_000

/**
 * Build the intelligence slice from the cast and the tab's `now`.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const intelligence = (cast: Cast, now: number): IntelligenceSlice => ({
  connections: cast.intelligence.providers.map((provider, index) => ({
    id: provider.id,
    provider: provider.provider,
    name: provider.name,
    createdAt: now - (index + 3) * day,
    lastUsedAt: now - (index + 1) * 3_600_000,
    enabled: true
  })),
  costs: []
})
