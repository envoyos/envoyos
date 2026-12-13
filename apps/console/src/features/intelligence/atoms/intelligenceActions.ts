/**
 * Agent runs, MCP sessions and budgets.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import { installation } from "@envoyos/protocol/AI"
import { registration } from "@envoyos/protocol/Mcp"
import { Effect, Schema } from "effect"
import { Atom } from "effect/reactivity"

import type { Operation } from "../../../atoms/operation.ts"

const agentsCancelAtom = EnvoyosApiClient.mutation("agents", "cancel")

const installAtom = EnvoyosApiClient.mutation("intelligence", "install").pipe(Atom.setIdleTTL(0))

const issueAtom = EnvoyosApiClient.mutation("mcp", "issue").pipe(Atom.setIdleTTL(0))
const revokeAtom = EnvoyosApiClient.mutation("mcp", "revoke")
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

  installModels: Effect.fnUntraced(function*({ row }, get) {
    const payload = yield* Schema.decodeUnknownEffect(installation)(row)

    return yield* get.setResult(installAtom, { reactivityKeys: queryKeys.intelligence.invalidate, payload })
  }),

  issueTide: Effect.fnUntraced(function*({ row }, get) {
    const payload = yield* Schema.decodeUnknownEffect(registration)(row)

    return yield* get.setResult(issueAtom, { reactivityKeys: queryKeys.intelligence.invalidate, payload })
  }),

  revokeClient: ({ params }, get) =>
    get.setResult(revokeAtom, { reactivityKeys: queryKeys.intelligence.invalidate, params }),

  close: ({ params }, get) =>
    get.setResult(mcpCloseAtom, { reactivityKeys: queryKeys.intelligence.invalidate, params }),

  budget: ({ value }, get) => get.setResult(intelligenceBudgetAtom, {
    reactivityKeys: queryKeys.intelligence.invalidate,
    payload: { limit: Number(value), period: "month" }
  })
} satisfies Record<string, Operation>
