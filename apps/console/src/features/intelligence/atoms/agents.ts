/**
 * Agents, their run history and the bindings their tools come from.
 * @stability unstable
 * @since 0.0.1
 */
import { agentApplication, AgentRun, AgentRunDetail, AgentSummary } from "@envoyos/api/Agents"
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import type { configure } from "@envoyos/protocol/Agents"
import { Missing } from "@envoyos/sdk/Errors"
import { AgentId, AgentRunId } from "@envoyos/sdk/Identifiers"
import { Effect, Option, Schema } from "effect"
import { Atom } from "effect/reactivity"

import { endpointWrite } from "../../../atoms/endpointWrite.ts"
import { previewQuery, previewView, previewWrite } from "../../../atoms/preview.ts"
import { AgentBinding, IntegrationOperation } from "../model/agentAccess.ts"

const decodeAgents = Schema.decodeUnknownEffect(Schema.Array(AgentSummary))

const decodeRuns = Schema.decodeUnknownEffect(Schema.Array(AgentRun))

const runId = Schema.decodeUnknownOption(AgentRunId)

// Preview writes change fixtures in memory and invalidate no keys, so each one rereads the lists it changed.
const refreshAgents = (get: Atom.FnContext) => () =>
  Effect.sync(() => {
    get.refresh(agentsAtom)
    get.refresh(agentRunsAtom)
  })

/**
 * Every agent with its pause state.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const agentsAtom = previewQuery(
  EnvoyosApiClient.query("agents", "list", { reactivityKeys: queryKeys.agents.list, timeToLive: "1 minute" }),
  (preview, get) => preview.list(previewView("agents"), get).pipe(Effect.flatMap(decodeAgents))
)

/**
 * Apps that can run agents, with their templates. Installing an app changes this list.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const agentSetupAtom = previewQuery(
  EnvoyosApiClient.query("agents", "setup", {
    reactivityKeys: [...queryKeys.agents.list, ...queryKeys.platform.list],
    timeToLive: "1 minute"
  }),
  (preview, get) =>
    preview.detail(previewView("agents"), get).pipe(
      Effect.flatMap(Schema.decodeUnknownEffect(Schema.Array(agentApplication)))
    )
)

/**
 * Agent runs, newest first.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const agentRunsAtom = previewQuery(
  EnvoyosApiClient.query("agents", "history", { reactivityKeys: queryKeys.agents.list, timeToLive: "1 minute" }),
  (preview, get) => preview.list(previewView("agent-runs"), get).pipe(Effect.flatMap(decodeRuns))
)

/**
 * One agent run with its steps, by the ID in the URL. An ID that is not a run ID fails with `Missing`. Preview builds
 * the run from the run list and its step fixtures.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const agentRunAtom = Atom.family((id: string) =>
  previewQuery(
    Option.match(runId(id), {
      onNone: () => Atom.make(Effect.fail(new Missing({}))),
      onSome: (id) =>
        EnvoyosApiClient.query("agents", "inspect", {
          params: { id },
          reactivityKeys: queryKeys.agents.detail(id),
          timeToLive: "1 minute"
        })
    }),
    (preview, get) =>
      Effect.all([
        preview.list(previewView("agent-runs"), get),
        preview.detail(previewView("agent-runs", id), get)
      ]).pipe(
        Effect.flatMap(([runs, steps]) =>
          Schema.decodeUnknownEffect(AgentRunDetail)({
            ...runs.find((run) => run.id === id),
            steps: steps.map((step) => ({ run: id, generation: 1, operation: null, reference: null, ...step })),
            answer: null
          })
        )
      )
  )
)

/**
 * The bindings an agent may take tools from.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const agentBindingsAtom = previewQuery(
  Atom.mapResult(
    EnvoyosApiClient.query("integrations", "bindings", {
      reactivityKeys: queryKeys.bindings.list,
      timeToLive: "1 minute"
    }),
    (rows): ReadonlyArray<AgentBinding> => rows
  ),
  (preview, get) =>
    preview.list(previewView("bindings"), get).pipe(
      Effect.flatMap(Schema.decodeUnknownEffect(Schema.Array(AgentBinding)))
    )
)

/**
 * The operation catalogue, for each grant's approval policy.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const operationsAtom = previewQuery(
  Atom.mapResult(
    EnvoyosApiClient.query("integrations", "operations", {
      query: {},
      reactivityKeys: queryKeys.tools.list,
      timeToLive: "1 minute"
    }),
    (rows): ReadonlyArray<IntegrationOperation> => rows
  ),
  (preview, get) =>
    preview.list(previewView("integrations"), get).pipe(
      Effect.flatMap(Schema.decodeUnknownEffect(Schema.Array(IntegrationOperation)))
    )
)

/**
 * Create an agent (`"new"`) or save a new revision of one.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const saveAgent = Atom.family((id: string) =>
  previewWrite(
    EnvoyosApiClient.runtime.fn<typeof configure.Type>()(
      Effect.fnUntraced(function*(payload) {
        const client = yield* EnvoyosApiClient

        return yield* client.agents.configure({ payload }).pipe(endpointWrite(queryKeys.agents.changed(id)))
      })
    ),
    (payload, preview, get) =>
      preview.write("saveAgent")({ row: payload, params: { id }, key: "", value: "" }, get).pipe(
        Effect.andThen(Schema.decodeUnknownEffect(AgentId)(payload.previous?.id ?? crypto.randomUUID())),
        Effect.map((agent) => ({ id: agent, app: payload.app, revision: 1, name: payload.definition.name })),
        Effect.tap(refreshAgents(get))
      )
  ).pipe(Atom.setIdleTTL(0))
)

/**
 * Revoke one agent revision.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const revokeAgent = Atom.family((id: AgentId) =>
  previewWrite(
    EnvoyosApiClient.runtime.fn<{ readonly revision: number }>()(
      Effect.fnUntraced(function*(payload) {
        const client = yield* EnvoyosApiClient

        return yield* client.agents.revoke({ params: { id }, payload }).pipe(
          endpointWrite(queryKeys.agents.changed(id))
        )
      })
    ),
    ({ revision }, preview, get) =>
      preview.write("revokeAgent")({ row: { id }, params: { id }, key: "", value: "" }, get).pipe(
        Effect.tap(refreshAgents(get)),
        Effect.as({ id, revision, active: false })
      )
  ).pipe(Atom.setIdleTTL(0))
)

/**
 * Pause or resume agent runs for every app, or for one app.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const pauseAgents = previewWrite(
  EnvoyosApiClient.runtime.fn<{ readonly paused: boolean; readonly app?: string }>()(
    Effect.fnUntraced(function*(payload) {
      const client = yield* EnvoyosApiClient

      return yield* client.agents.stop({ payload }).pipe(endpointWrite(queryKeys.agents.invalidate))
    })
  ),
  (payload, preview, get) =>
    preview.write("pauseAgents")({ row: payload, params: { id: "" }, key: "", value: "" }, get).pipe(
      Effect.tap(refreshAgents(get)),
      Effect.as(payload)
    )
)

/**
 * Cancel one agent run. Its workflow run changes too.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const stopAgentRun = Atom.family((id: AgentRunId) =>
  previewWrite(
    EnvoyosApiClient.runtime.fn<void>()(
      Effect.fnUntraced(function*() {
        const client = yield* EnvoyosApiClient

        return yield* client.agents.cancel({ params: { id } }).pipe(
          endpointWrite([...queryKeys.agents.changed(id), ...queryKeys.runs.invalidate])
        )
      })
    ),
    (_, preview, get) =>
      preview.write("cancel")({ row: { id }, params: { id }, key: "", value: "" }, get).pipe(
        Effect.tap(() => Effect.sync(() => get.refresh(agentRunAtom(id)))),
        Effect.tap(refreshAgents(get)),
        Effect.as({ cancelled: 1 })
      )
  ).pipe(Atom.setIdleTTL(0))
)
