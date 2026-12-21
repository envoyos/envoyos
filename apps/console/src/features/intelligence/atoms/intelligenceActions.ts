/**
 * Agent runs, MCP sessions and budgets.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import { configure } from "@envoyos/protocol/Agents"
import { budget, settlement } from "@envoyos/protocol/ai/Budgets"
import { changeConnection, newConnection } from "@envoyos/protocol/ai/Connections"
import { assignment, profile, providers } from "@envoyos/protocol/ai/Profiles"
import { evaluation } from "@envoyos/protocol/Knowledge"
import { mcpRegistration } from "@envoyos/protocol/Mcp"
import { AgentId, AgentRunId } from "@envoyos/sdk/Identifiers"
import { Effect, Schema } from "effect"
import { Atom } from "effect/reactivity"

import type { Operation } from "../../../atoms/operation.ts"

const settleAtom = EnvoyosApiClient.mutation("intelligence", "settle")
const saveAgentAtom = EnvoyosApiClient.mutation("agents", "configure")
const revokeAgentAtom = EnvoyosApiClient.mutation("agents", "revoke")
const pauseAgentsAtom = EnvoyosApiClient.mutation("agents", "stop")
const agentsCancelAtom = EnvoyosApiClient.mutation("agents", "cancel")

const addConnectionAtom = EnvoyosApiClient.mutation("intelligence", "addConnection").pipe(Atom.setIdleTTL(0))
const updateConnectionAtom = EnvoyosApiClient.mutation("intelligence", "updateConnection").pipe(Atom.setIdleTTL(0))
const evaluateAtom = EnvoyosApiClient.mutation("intelligence", "evaluate")
const testConnectionAtom = EnvoyosApiClient.mutation("intelligence", "testConnection")
const assignAtom = EnvoyosApiClient.mutation("intelligence", "assignRole")
const configureAtom = EnvoyosApiClient.mutation("intelligence", "configure")

const denyAtom = EnvoyosApiClient.mutation("mcp", "deny").pipe(Atom.setIdleTTL(0))
const approveAtom = EnvoyosApiClient.mutation("mcp", "approve").pipe(Atom.setIdleTTL(0))
const revokeAtom = EnvoyosApiClient.mutation("mcp", "revoke")
const mcpCloseAtom = EnvoyosApiClient.mutation("mcp", "close")

const removeBudgetAtom = EnvoyosApiClient.mutation("intelligence", "removeBudget")

const intelligenceBudgetAtom = EnvoyosApiClient.mutation("intelligence", "budget")

/**
 * Agent runs, MCP sessions and budgets for the current grant.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const intelligenceCommands = {
  saveAgent: Effect.fnUntraced(function*({ row }, get) {
    const payload = yield* Schema.decodeUnknownEffect(configure)(row)

    return yield* get.setResult(saveAgentAtom, { reactivityKeys: queryKeys.intelligence.invalidate, payload })
  }),
  revokeAgent: ({ row, params }, get) =>
    Effect.flatMap(
      Schema.decodeUnknownEffect(Schema.Struct({ id: AgentId }))(params),
      (params) =>
        get.setResult(revokeAgentAtom, {
          reactivityKeys: queryKeys.intelligence.invalidate,
          params,
          payload: { revision: Number(row.revision) }
        })
    ),

  pauseAgents: ({ row }, get) => get.setResult(pauseAgentsAtom, {
    reactivityKeys: queryKeys.intelligence.invalidate,
    payload: { paused: row.paused === true, ...(typeof row.app === "string" && { app: row.app }) }
  }),

  settle: Effect.fnUntraced(function*({ row }, get) {
    const payload = yield* Schema.decodeUnknownEffect(settlement)(row)

    return yield* get.setResult(settleAtom, { reactivityKeys: queryKeys.intelligence.invalidate, payload })
  }),

  stop: ({ params }, get) =>
    Effect.flatMap(
      Schema.decodeUnknownEffect(Schema.Struct({ id: AgentRunId }))(params),
      (params) =>
        get.setResult(agentsCancelAtom, {
          reactivityKeys: [...queryKeys.intelligence.changed(params.id), ...queryKeys.runs.invalidate],
          params
        })
    ),

  assignRole: Effect.fnUntraced(function*({ row }, get) {
    const payload = yield* Schema.decodeUnknownEffect(assignment)(row)
    return yield* get.setResult(assignAtom, { reactivityKeys: queryKeys.intelligence.invalidate, payload })
  }),
  saveProfile: Effect.fnUntraced(function*({ row }, get) {
    const payload = yield* Schema.decodeUnknownEffect(profile)(row)
    return yield* get.setResult(configureAtom, { reactivityKeys: queryKeys.intelligence.invalidate, payload })
  }),
  addConnection: Effect.fnUntraced(function*({ row }, get) {
    const payload = yield* Schema.decodeUnknownEffect(newConnection)(row)
    return yield* get.setResult(addConnectionAtom, { reactivityKeys: queryKeys.intelligence.invalidate, payload })
  }),
  updateConnection: Effect.fnUntraced(function*({ row, params }, get) {
    const payload = yield* Schema.decodeUnknownEffect(changeConnection)(row)
    return yield* get.setResult(updateConnectionAtom, {
      reactivityKeys: queryKeys.intelligence.invalidate,
      payload,
      params
    })
  }),
  testModel: Effect.fnUntraced(function*({ row }, get) {
    const payload = yield* Schema.decodeUnknownEffect(evaluation)(row)
    return yield* get.setResult(evaluateAtom, { payload, reactivityKeys: queryKeys.intelligence.invalidate })
  }),
  testConnection: Effect.fnUntraced(function*({ row, params }, get) {
    const provider = yield* Schema.decodeUnknownEffect(providers)(row.provider)
    return yield* get.setResult(testConnectionAtom, { payload: { provider }, params })
  }),

  consentMcp: Effect.fnUntraced(function*({ row }, get) {
    if (row.deny === true) {
      const request = yield* Schema.decodeUnknownEffect(mcpRegistration.fields.request)(row.request)
      return yield* get.setResult(denyAtom, { payload: { request } })
    }
    const payload = yield* Schema.decodeUnknownEffect(mcpRegistration)(row)

    return yield* get.setResult(approveAtom, { reactivityKeys: queryKeys.intelligence.invalidate, payload })
  }),

  revokeClient: ({ params }, get) =>
    get.setResult(revokeAtom, { reactivityKeys: queryKeys.intelligence.invalidate, params }),

  close: ({ params }, get) =>
    get.setResult(mcpCloseAtom, { reactivityKeys: queryKeys.intelligence.invalidate, params }),

  budget: Effect.fnUntraced(function*({ row }, get) {
    const payload = yield* Schema.decodeUnknownEffect(budget)(row)

    return yield* get.setResult(intelligenceBudgetAtom, { reactivityKeys: queryKeys.intelligence.invalidate, payload })
  }),

  removeBudget: ({ params }, get) =>
    get.setResult(removeBudgetAtom, { reactivityKeys: queryKeys.intelligence.invalidate, params })
} satisfies Record<string, Operation>
