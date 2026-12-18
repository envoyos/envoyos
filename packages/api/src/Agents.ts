/**
 * Policy configuration, durable agent submissions and sanitized status.
 *
 * @stability unstable
 * @since 0.0.1
 */
import * as Agents from "@envoyos/protocol/Agents"
import { Template } from "@envoyos/sdk/Agents"
import { Schema } from "effect"
import { HttpApiEndpoint, HttpApiGroup } from "effect/http-api"

import { limited, uuid, workflowErrors } from "./Contract.ts"

const error = [...workflowErrors, limited]

const params = { id: uuid }

const reference = { id: uuid, app: Schema.String, revision: Schema.Int, name: Schema.String }

const summary = {
  id: uuid,
  app: Schema.String,
  agent: uuid,
  revision: Schema.Int,
  parent: Schema.NullOr(uuid),
  status: Agents.status,
  turn: Schema.Int,
  calls: Schema.Int,
  cost: Schema.Int,
  budget: Schema.Int,
  reason: Schema.NullOr(Schema.String),
  receipt: Schema.NullOr(uuid),
  created: Schema.Int,
  updated: Schema.Int,
  deadline: Schema.Int,
  expires: Schema.Int
}

const step = Schema.Struct({
  run: uuid,
  generation: Schema.Int,
  kind: Schema.String,
  operation: Schema.NullOr(Schema.String),
  reference: Schema.NullOr(uuid),
  created: Schema.Int
})

const history = Schema.Array(Schema.Struct(summary))

const detail = Schema.Struct({ ...summary, steps: Schema.Array(step), answer: Schema.NullOr(Schema.String) })

const receipt = Schema.Struct({ id: uuid, status: Agents.status })

const cancelled = Schema.Struct({ cancelled: Schema.Int })

const stop = Schema.Struct({ paused: Schema.Boolean, app: Schema.optionalKey(Schema.NonEmptyString) })

/**
 * Eligible installation and reviewable templates for the owner editor.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const agentApplication = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  installed: Schema.Boolean,
  tools: Schema.Boolean,
  setup: Schema.optionalKey(Schema.Array(Schema.String)),
  templates: Schema.Array(Template)
})

/**
 * Owner-only settings, emergency switch and execution history.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const agents = HttpApiGroup.make("agents").add(
  HttpApiEndpoint.get("setup", "/system/agents/setup", {
    error,
    success: Schema.Array(agentApplication)
  }),
  HttpApiEndpoint.get("list", "/system/agents", {
    error,
    success: Schema.Array(
      Schema.Struct({
        ...reference,
        paused: Schema.Boolean,
        globalPaused: Schema.Boolean,
        definition: Schema.optionalKey(Agents.definition)
      })
    )
  }),
  HttpApiEndpoint.post("configure", "/system/agents", {
    error,
    payload: Agents.configure,
    success: Schema.Struct(reference)
  }),
  HttpApiEndpoint.post("revoke", "/system/agents/:id/revoke", {
    error,
    params,
    payload: Schema.Struct({ revision: Schema.Int }),
    success: Schema.Struct({ id: uuid, revision: Schema.Int, active: Schema.Boolean })
  }),
  HttpApiEndpoint.post("stop", "/system/agents/stop", { error, payload: stop, success: stop }),
  HttpApiEndpoint.get("history", "/system/agents/runs", { error, success: history }),
  HttpApiEndpoint.get("inspect", "/system/agents/runs/:id", { error, params, success: detail }),
  HttpApiEndpoint.post("cancel", "/system/agents/runs/:id/cancel", { error, params, success: cancelled })
)

/**
 * Registered applications receive summaries and run endpoints only.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const forApplication = <const Id extends string>(id: Id) =>
  HttpApiGroup.make(id).add(
    HttpApiEndpoint.get("list", "/agents", { error, success: Schema.Array(Schema.Struct(reference)) }),
    HttpApiEndpoint.post("run", "/agents/:id/run", { error, params, payload: Agents.submission, success: receipt }),
    HttpApiEndpoint.get("history", "/agents/runs", { error, success: history }),
    HttpApiEndpoint.get("inspect", "/agents/runs/:id", { error, params, success: detail }),
    HttpApiEndpoint.post("cancel", "/agents/runs/:id/cancel", { error, params, success: cancelled })
  )
