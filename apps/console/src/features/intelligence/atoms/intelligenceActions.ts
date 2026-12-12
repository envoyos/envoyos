/**
 * Agent runs, MCP sessions and budgets.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"

import type { Operation } from "../../../atoms/operation.ts"

const agentsCancelAtom = EnvoyosApiClient.mutation("agents", "cancel")

const mcpCloseAtom = EnvoyosApiClient.mutation("mcp", "close")

const intelligenceBudgetAtom = EnvoyosApiClient.mutation("intelligence", "budget")

/**
 * Agent runs, MCP sessions and budgets for the current grant.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const intelligenceCommands = {
  stop: ({ params }, get) => get.setResult(agentsCancelAtom, {
    reactivityKeys: [...queryKeys.intelligence.changed(params.id), ...queryKeys.runs.invalidate],
    params
  }),

  close: ({ params }, get) =>
    get.setResult(mcpCloseAtom, { reactivityKeys: queryKeys.intelligence.invalidate, params }),

  budget: ({ value }, get) => get.setResult(intelligenceBudgetAtom, {
    reactivityKeys: queryKeys.intelligence.invalidate,
    payload: { limit: Number(value), period: "month" }
  })
} satisfies Record<string, Operation>
