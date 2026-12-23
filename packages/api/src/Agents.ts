/**
 * Policy configuration, durable agent submissions and sanitized status.
 *
 * @stability unstable
 * @since 0.0.1
 */
import * as Agents from "@envoyos/protocol/Agents"
import { Template } from "@envoyos/sdk/Agents"
import { FreshSignInRequired, Malformed, Reauthorize } from "@envoyos/sdk/Errors"
import { AgentId, AgentRunId, RunId, Uuid } from "@envoyos/sdk/Identifiers"
import { Schema } from "effect"
import { HttpApiEndpoint, HttpApiGroup, OpenApi } from "effect/http-api"

import { cursorPage, operationErrors } from "./Contract.ts"
import { OwnerSession, Surface } from "./Security.ts"

const error = [...operationErrors, FreshSignInRequired, Reauthorize, Malformed]

const params = { id: AgentId }

const runParams = { id: AgentRunId }

const reference = { id: AgentId, app: Schema.String, revision: Schema.Int, name: Schema.String }

const summary = {
  id: AgentRunId,
  app: Schema.String,
  agent: AgentId,
  revision: Schema.Int,
  parent: Schema.NullOr(AgentRunId),
  status: Agents.RunStatus,
  turn: Schema.Int,
  calls: Schema.Int,
  cost: Schema.Int,
  budget: Schema.Int,
  reason: Schema.NullOr(Schema.String),
  receipt: Schema.NullOr(Uuid),
  // The provided-operation run the agent waits on or failed with.
  call: Schema.NullOr(RunId),
  created: Schema.Int,
  updated: Schema.Int,
  deadline: Schema.Int,
  expires: Schema.Int
}

const step = Schema.Struct({
  run: AgentRunId,
  generation: Schema.Int,
  kind: Schema.String,
  operation: Schema.NullOr(Schema.String),
  reference: Schema.NullOr(Uuid),
  created: Schema.Int
})

/**
 * One agent run as the run list and the run page show it.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const AgentRun = Schema.Struct(summary)

const history = cursorPage(AgentRun)
const historyQuery = { before: Schema.optionalKey(AgentRunId) }

/**
 * One agent run with its steps and final answer.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const AgentRunDetail = Schema.Struct({
  ...summary,
  steps: Schema.Array(step),
  answer: Schema.NullOr(Schema.String)
})

const detail = AgentRunDetail

const receipt = Schema.Struct({ id: AgentRunId, status: Agents.RunStatus })

const cancelled = Schema.Struct({ cancelled: Schema.Int })

/**
 * An agent with its pause state and, while it is active, its definition.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const AgentSummary = Schema.Struct({
  ...reference,
  paused: Schema.Boolean,
  globalPaused: Schema.Boolean,
  definition: Schema.optionalKey(Agents.Definition)
})

const stop = Schema.Struct({ paused: Schema.Boolean, app: Schema.optionalKey(Schema.NonEmptyString) })

/**
 * A provided operation an app's agents may be granted, because the app holds a granted link to it and the provider
 * offers it to agents.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const AgentOperation = Schema.Struct({
  ...Agents.OperationGrant.fields,
  title: Schema.String,
  description: Schema.String,
  risk: Schema.Literals(["read", "write"])
})

/**
 * Eligible installation and reviewable templates for the owner editor. `operations` lists the provided operations
 * its agents may use.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const AgentApplication = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  installed: Schema.Boolean,
  tools: Schema.Boolean,
  setup: Schema.optionalKey(Schema.Array(Schema.String)),
  operations: Schema.optionalKey(Schema.Array(AgentOperation)),
  templates: Schema.Array(Template)
})

/**
 * Owner-only settings, emergency switch and execution history.
 *
 * @stability unstable
 * @category groups
 * @since 0.0.1
 */
export const agents = HttpApiGroup.make("agents").add(
  HttpApiEndpoint.get("setup", "/system/agents/setup", {
    error,
    success: Schema.Array(AgentApplication)
  }).annotate(OpenApi.Summary, "List apps and templates available to agents"),
  HttpApiEndpoint.get("list", "/system/agents", {
    error,
    success: Schema.Array(AgentSummary)
  }).annotate(OpenApi.Summary, "List agents with their definitions"),
  HttpApiEndpoint.post("configure", "/system/agents", {
    error,
    payload: Agents.Configure,
    success: Schema.Struct(reference)
  }).annotate(OpenApi.Summary, "Create or update an agent"),
  HttpApiEndpoint.post("revoke", "/system/agents/:id/revoke", {
    error,
    params,
    payload: Schema.Struct({ revision: Schema.Int }),
    success: Schema.Struct({ id: AgentId, revision: Schema.Int, active: Schema.Boolean })
  }).annotate(OpenApi.Summary, "Revoke an agent"),
  HttpApiEndpoint.post("stop", "/system/agents/stop", { error, payload: stop, success: stop }).annotate(
    OpenApi.Summary,
    "Pause or resume agents for all apps or one app"
  ),
  HttpApiEndpoint.get("history", "/system/agents/runs", { error, query: historyQuery, success: history }).annotate(
    OpenApi.Summary,
    "List agent runs, 100 per page, newest first"
  ),
  HttpApiEndpoint.get("inspect", "/system/agents/runs/:id", { error, params: runParams, success: detail }).annotate(
    OpenApi.Summary,
    "Read one agent run"
  ),
  HttpApiEndpoint.post("cancel", "/system/agents/runs/:id/cancel", { error, params: runParams, success: cancelled })
    .annotate(
      OpenApi.Summary,
      "Cancel an agent run"
    )
).middleware(OwnerSession).annotate(OpenApi.Description, "Send the __Host-system session cookie, and x-csrf on POST.")

/**
 * Summaries and run endpoints for one registered application under `/<app>/agents`. Only the owner's session for
 * that app is admitted.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const forApplication = <const App extends string>(app: App) =>
  HttpApiGroup.make(`agents:${app}`).add(
    HttpApiEndpoint.get("list", "/agents", { error, success: Schema.Array(Schema.Struct(reference)) }).annotate(
      OpenApi.Summary,
      "List the app's agents"
    ),
    HttpApiEndpoint.post("run", "/agents/:id/run", { error, params, payload: Agents.AgentSubmission, success: receipt })
      .annotate(OpenApi.Summary, "Run one of the app's agents"),
    HttpApiEndpoint.get("history", "/agents/runs", { error, query: historyQuery, success: history }).annotate(
      OpenApi.Summary,
      "List the app's agent runs, 100 per page, newest first"
    ),
    HttpApiEndpoint.get("inspect", "/agents/runs/:id", { error, params: runParams, success: detail }).annotate(
      OpenApi.Summary,
      "Read one of the app's agent runs"
    ),
    HttpApiEndpoint.post("cancel", "/agents/runs/:id/cancel", { error, params: runParams, success: cancelled })
      .annotate(
        OpenApi.Summary,
        "Cancel one of the app's agent runs"
      )
  )
    .prefix(`/${app}`)
    .middleware(OwnerSession)
    .annotate(Surface, app)
    .annotate(OpenApi.Description, `Send the __Host-${app} session cookie, and x-csrf on POST.`)
