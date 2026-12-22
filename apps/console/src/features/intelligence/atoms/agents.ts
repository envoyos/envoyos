/**
 * Agents, their run history and the bindings their tools come from.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import type { Configure } from "@envoyos/protocol/Agents"
import { Missing } from "@envoyos/sdk/Errors"
import { type AgentId, AgentRunId } from "@envoyos/sdk/Identifiers"
import { Effect, Option, Schema } from "effect"
import { Atom } from "effect/reactivity"

import { endpointWrite } from "../../../atoms/endpointWrite.ts"
import type { AgentBinding, IntegrationOperation } from "../model/agentAccess.ts"

const runId = Schema.decodeUnknownOption(AgentRunId)

/**
 * Every agent with its pause state.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const agentsAtom = EnvoyosApiClient.query("agents", "list", {
  reactivityKeys: queryKeys.agents.list,
  timeToLive: "1 minute"
})

/**
 * Apps that can run agents, with their templates. Installing an app changes this list.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const agentSetupAtom = EnvoyosApiClient.query("agents", "setup", {
  reactivityKeys: [...queryKeys.agents.list, ...queryKeys.platform.list],
  timeToLive: "1 minute"
})

/**
 * Agent runs, newest first.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const agentRunsAtom = EnvoyosApiClient.query("agents", "history", {
  reactivityKeys: queryKeys.agents.list,
  timeToLive: "1 minute"
})

/**
 * One agent run with its steps, by the ID in the URL. An ID that is not a run ID fails with `Missing`.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const agentRunAtom = Atom.family((id: string) =>
  Option.match(runId(id), {
    onNone: () => Atom.make(Effect.fail(new Missing({}))),
    onSome: (id) =>
      EnvoyosApiClient.query("agents", "inspect", {
        params: { id },
        reactivityKeys: queryKeys.agents.detail(id),
        timeToLive: "1 minute"
      })
  })
)

/**
 * The bindings an agent may take tools from.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const agentBindingsAtom = Atom.mapResult(
  EnvoyosApiClient.query("integrations", "bindings", {
    reactivityKeys: queryKeys.bindings.list,
    timeToLive: "1 minute"
  }),
  (rows): ReadonlyArray<AgentBinding> => rows
)

/**
 * The operation catalogue, for each grant's approval policy.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const operationsAtom = Atom.mapResult(
  EnvoyosApiClient.query("integrations", "operations", {
    query: {},
    reactivityKeys: queryKeys.tools.list,
    timeToLive: "1 minute"
  }),
  (rows): ReadonlyArray<IntegrationOperation> => rows
)

/**
 * Create an agent (`"new"`) or save a new revision of one.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const saveAgent = Atom.family((id: string) =>
  EnvoyosApiClient.runtime.fn<typeof Configure.Type>()(
    Effect.fnUntraced(function*(payload) {
      const client = yield* EnvoyosApiClient

      return yield* client.agents.configure({ payload }).pipe(endpointWrite(queryKeys.agents.changed(id)))
    })
  ).pipe(Atom.setIdleTTL(0))
)

/**
 * Revoke one agent revision.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const revokeAgent = Atom.family((id: AgentId) =>
  EnvoyosApiClient.runtime.fn<{ readonly revision: number }>()(
    Effect.fnUntraced(function*(payload) {
      const client = yield* EnvoyosApiClient

      return yield* client.agents.revoke({ params: { id }, payload }).pipe(
        endpointWrite(queryKeys.agents.changed(id))
      )
    })
  ).pipe(Atom.setIdleTTL(0))
)

/**
 * Pause or resume agent runs for every app, or for one app.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const pauseAgents = EnvoyosApiClient.runtime.fn<{ readonly paused: boolean; readonly app?: string }>()(
  Effect.fnUntraced(function*(payload) {
    const client = yield* EnvoyosApiClient

    return yield* client.agents.stop({ payload }).pipe(endpointWrite(queryKeys.agents.invalidate))
  })
)

/**
 * Cancel one agent run. Its workflow run changes too.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const stopAgentRun = Atom.family((id: AgentRunId) =>
  EnvoyosApiClient.runtime.fn<void>()(
    Effect.fnUntraced(function*() {
      const client = yield* EnvoyosApiClient

      return yield* client.agents.cancel({ params: { id } }).pipe(
        endpointWrite([...queryKeys.agents.changed(id), ...queryKeys.runs.invalidate])
      )
    })
  ).pipe(Atom.setIdleTTL(0))
)
