/**
 * Typed connection management, operation discovery, approval, execution and sync.
 *
 * @stability unstable
 * @since 0.0.1
 */
import * as Integrations from "@envoyos/protocol/Integrations"
import { Schema } from "effect"
import { HttpApiEndpoint, HttpApiGroup, OpenApi } from "effect/http-api"

import { uuid, workflowErrors } from "./Contract.ts"

const text = Schema.String

const integer = Schema.Int

const nullable = Schema.NullOr(text)

const timestamp = Schema.NullOr(integer)

const names = Schema.Array(text)

const params = { id: uuid }

const query = { q: Schema.optionalKey(text) }

const error = [...workflowErrors, Schema.TaggedStruct("Limited", {}).annotate({ httpApiStatus: 429 })]

const revision = Schema.Int.check(Schema.isGreaterThan(0))

const connection = Schema.Struct({
  id: uuid,
  provider: text,
  subject: text,
  origin: text,
  label: text,
  description: text,
  revision,
  scopes: names,
  state: text,
  health: text,
  expires: timestamp,
  checked: timestamp,
  lastUsed: timestamp,
  revocation: nullable,
  failures: integer,
  cooldown: timestamp
})

const binding = {
  id: uuid,
  app: text,
  slot: text,
  environment: Integrations.environment,
  connection: uuid,
  connectionRevision: integer,
  kind: text,
  target: text,
  revision,
  active: Schema.Boolean
}

const slots = Schema.Array(Schema.Struct({ ...binding, provider: text, operations: names }))

const changed = Schema.Struct(binding)

const catalogue = Schema.Array(Schema.Struct({
  name: text,
  description: text,
  provider: text,
  target: text,
  risk: text,
  scopes: names,
  paged: Schema.Boolean,
  approval: Schema.Boolean
}))

const description = Schema.Struct({ name: text, input: Schema.JsonObject, output: Schema.JsonObject })

const receipt = Schema.Struct({
  id: uuid,
  app: text,
  binding: uuid,
  connection: uuid,
  revision,
  operation: text,
  target: text,
  source: text,
  state: text,
  digest: text,
  reason: nullable,
  started: integer,
  updated: integer,
  trace: text,
  attempts: integer,
  approvedBy: Schema.NullOr(uuid)
})

const result = Schema.Struct({ receipt, data: Schema.Json, next: nullable })

const sync = Schema.Struct({
  id: uuid,
  binding: uuid,
  revision,
  operation: text,
  interval: integer,
  due: integer,
  generation: integer,
  pages: integer,
  state: text,
  lastSuccess: timestamp,
  reason: nullable
})

/**
 * Owner operations on the central API host. Only the callback accepts an authorization code.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const integrations = HttpApiGroup.make("integrations").add(
  HttpApiEndpoint.get("providers", "/system/integrations/providers", {
    error,
    success: Schema.Array(Schema.Struct({ id: text, authentication: text, targets: names }))
  }),
  HttpApiEndpoint.get("operations", "/system/integrations/operations", { error, query, success: catalogue }),
  HttpApiEndpoint.get("describe", "/system/integrations/operations/:name", {
    error,
    params: { name: text },
    success: description
  }),
  HttpApiEndpoint.post("testOperation", "/system/integrations/:app/execute", {
    error,
    params: { app: text },
    payload: Integrations.invocation,
    success: result
  })
    .annotate(
      OpenApi.Description,
      "Runs with the application's grants. A write returns a pending receipt. Review, approve and resend the identical request."
    ),
  HttpApiEndpoint.get("connections", "/system/connections", { error, success: Schema.Array(connection) }),
  HttpApiEndpoint.get("connection", "/system/connections/:id", { error, params, success: connection }),
  HttpApiEndpoint.post("google", "/system/connections/google", {
    error,
    payload: Integrations.authorize,
    success: Schema.Struct({ url: text })
  }),
  HttpApiEndpoint.get("callback", "/integrations/google/callback", {
    error,
    query: { state: text, code: Schema.optionalKey(text), error: Schema.optionalKey(text) },
    success: Schema.Void
  }),
  HttpApiEndpoint.post("workspace", "/system/connections/workspace", { error, success: connection }),
  HttpApiEndpoint.post("token", "/system/connections/token", {
    error,
    payload: Integrations.tokenConnection,
    success: connection
  }),
  HttpApiEndpoint.post("posthog", "/system/connections/posthog", {
    error,
    payload: Integrations.posthog,
    success: connection
  }),
  HttpApiEndpoint.post("label", "/system/connections/:id/label", {
    error,
    params,
    payload: Integrations.rename,
    success: connection
  }),
  HttpApiEndpoint.post("test", "/system/connections/:id/test", {
    error,
    params,
    success: Schema.Struct({ id: uuid, health: text, checked: integer })
  }),
  HttpApiEndpoint.post("disconnect", "/system/connections/:id/disconnect", { error, params, success: connection }),
  HttpApiEndpoint.post("targets", "/system/connections/:id/targets", {
    error,
    params,
    payload: Schema.Struct({ kind: text, cursor: Schema.optionalKey(text) }),
    success: Schema.Struct({
      targets: Schema.Array(Schema.Struct({ kind: text, id: text, label: text })),
      next: nullable
    })
  }),
  HttpApiEndpoint.get("bindings", "/system/bindings", { error, success: slots }),
  HttpApiEndpoint.post("assign", "/system/bindings", { error, payload: Integrations.bind, success: changed }),
  HttpApiEndpoint.post("revoke", "/system/bindings/:id/revoke", {
    error,
    params,
    payload: Schema.Struct({ revision, operation: Schema.optionalKey(Schema.NonEmptyString) }),
    success: changed
  }),
  HttpApiEndpoint.get("history", "/system/executions", { error, success: Schema.Array(receipt) }),
  HttpApiEndpoint.get("execution", "/system/executions/:id", { error, params, success: receipt }),
  HttpApiEndpoint.get("review", "/system/executions/:id/review", {
    error,
    params,
    success: Schema.Struct({ receipt, request: Integrations.invocation })
  }),
  HttpApiEndpoint.post("decide", "/system/executions/:id/decision", {
    error,
    params,
    payload: Integrations.decision,
    success: receipt
  }),
  HttpApiEndpoint.get("syncs", "/system/syncs", { error, success: Schema.Array(sync) }),
  HttpApiEndpoint.post("schedule", "/system/syncs/:app", {
    error,
    params: { app: text },
    payload: Integrations.schedule,
    success: sync
  }),
  HttpApiEndpoint.post("change", "/system/syncs/:id/change", {
    error,
    params,
    payload: Schema.Struct({ action: Schema.Literals(["pause", "refresh"]) }),
    success: sync
  })
)

/**
 * Apps can discover only their own active bindings and granted operations.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const forApplication = (id: string) =>
  HttpApiGroup.make(id).add(
    HttpApiEndpoint.get("bindings", "/integrations", { error, success: slots }),
    HttpApiEndpoint.get("operations", "/integrations/:id/operations", { error, query, params, success: catalogue }),
    HttpApiEndpoint.get("describe", "/integrations/:id/operations/:name", {
      error,
      params: { id: uuid, name: text },
      success: description
    }),
    HttpApiEndpoint.post("execute", "/integrations/execute", {
      error,
      payload: Integrations.invocation,
      success: result
    }),
    HttpApiEndpoint.get("snapshot", "/integrations/syncs/:id", { error, params, success: Schema.Array(Schema.Json) })
  )
