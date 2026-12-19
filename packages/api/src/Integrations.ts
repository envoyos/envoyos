/**
 * Typed connection management, operation discovery, approval, execution and sync.
 *
 * @stability unstable
 * @since 0.0.1
 */
import * as Integrations from "@envoyos/protocol/Integrations"
import { importApi } from "@envoyos/protocol/OpenApi"
import { apiSignIn, discovery, providerSetup } from "@envoyos/protocol/OpenApiOAuth"
import { Setup } from "@envoyos/sdk/Connections"
import { Schema } from "effect"
import { HttpApiEndpoint, HttpApiGroup, OpenApi } from "effect/http-api"

import { limited, reauthorize, uuid, workflowErrors } from "./Contract.ts"

const nullable = Schema.NullOr(Schema.String)

const timestamp = Schema.NullOr(Schema.Int)

const names = Schema.Array(Schema.String)

const params = { id: uuid }

const query = { q: Schema.optionalKey(Schema.String) }

const error = [...workflowErrors, limited, reauthorize]

const revision = Schema.Int.check(Schema.isGreaterThan(0))

const connection = Schema.Struct({
  id: uuid,
  provider: Schema.String,
  subject: Schema.String,
  oauth: Schema.optionalKey(Schema.Boolean),
  origin: Schema.String,
  label: Schema.String,
  description: Schema.String,
  revision,
  scopes: names,
  state: Schema.String,
  health: Schema.String,
  expires: timestamp,
  checked: timestamp,
  lastUsed: timestamp,
  createdAt: Schema.optionalKey(timestamp),
  rotatedAt: Schema.optionalKey(timestamp),
  credentialUsedAt: Schema.optionalKey(timestamp),
  revocation: nullable,
  failures: Schema.Int,
  cooldown: timestamp
})

const binding = {
  id: uuid,
  app: Schema.String,
  slot: Schema.String,
  environment: Integrations.environment,
  connection: uuid,
  connectionRevision: Schema.Int,
  kind: Schema.String,
  target: Schema.String,
  revision,
  policy: Schema.optionalKey(Integrations.bindingPolicy),
  active: Schema.Boolean
}

const slot = { ...binding, provider: Schema.String, operations: names }

const slots = Schema.Array(Schema.Struct(slot))

const changed = Schema.Struct(binding)

const listedAccount = Schema.Struct({ ...connection.fields, environment: Integrations.environment })

const catalogue = Schema.Array(Schema.Struct({
  name: Schema.String,
  description: Schema.String,
  provider: Schema.String,
  target: Schema.String,
  risk: Schema.String,
  scopes: names,
  paged: Schema.Boolean,
  approval: Schema.Boolean
}))

const description = Schema.Struct({ name: Schema.String, input: Schema.JsonObject, output: Schema.JsonObject })

const receipt = Schema.Struct({
  id: uuid,
  app: Schema.String,
  binding: uuid,
  connection: uuid,
  revision,
  operation: Schema.String,
  target: Schema.String,
  source: Schema.String,
  state: Schema.String,
  digest: Schema.String,
  reason: nullable,
  started: Schema.Int,
  updated: Schema.Int,
  trace: Schema.String,
  attempts: Schema.Int,
  approvedBy: Schema.NullOr(uuid)
})

const result = Schema.Struct({ receipt, data: Schema.Json, next: nullable })

const sync = Schema.Struct({
  id: uuid,
  binding: uuid,
  revision,
  operation: Schema.String,
  interval: Schema.Int,
  due: Schema.Int,
  generation: Schema.Int,
  pages: Schema.Int,
  state: Schema.String,
  lastSuccess: timestamp,
  reason: nullable,
  failures: Schema.Int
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
    success: Schema.Array(Schema.Struct({ id: Schema.String, authentication: names, targets: names }))
  }),
  HttpApiEndpoint.get("operations", "/system/integrations/operations", { error, query, success: catalogue }),
  HttpApiEndpoint.get("describe", "/system/integrations/operations/:name", {
    error,
    params: { name: Schema.String },
    success: description
  }),
  HttpApiEndpoint.post("previewOperation", "/system/integrations/:app/preview", {
    error,
    params: { app: Schema.String },
    payload: Integrations.invocation,
    success: Schema.Struct({
      provider: Schema.String,
      target: Schema.String,
      operation: Schema.String,
      inputFields: names,
      approval: Schema.Boolean,
      dailyRemaining: timestamp
    })
  }),
  HttpApiEndpoint.post("resumeOperation", "/system/integrations/:app/resume", {
    error,
    params: { app: Schema.String },
    payload: Schema.Struct({ binding: uuid, receipt: uuid }),
    success: result
  }),
  HttpApiEndpoint.post("testOperation", "/system/integrations/:app/execute", {
    error,
    params: { app: Schema.String },
    payload: Integrations.invocation,
    success: result
  })
    .annotate(
      OpenApi.Description,
      "Runs with the application's grants. A write returns a pending receipt. Review, approve and resend the identical request."
    ),
  HttpApiEndpoint.post("discoverApi", "/system/connections/openapi/discovery", {
    error,
    payload: discovery,
    success: providerSetup
  }),
  HttpApiEndpoint.post("authorizeApi", "/system/connections/openapi/authorize", {
    error,
    payload: apiSignIn,
    success: Schema.Struct({ url: Schema.String })
  }),
  HttpApiEndpoint.get("apiClient", "/integrations/openapi/:key/client.json", {
    params: { key: Schema.String.check(Schema.isPattern(/^[a-zA-Z0-9_-]{43}$/)) },
    success: Schema.JsonObject
  }),
  HttpApiEndpoint.get("apiCallback", "/integrations/openapi/:key/callback", {
    params: { key: Schema.String },
    query: {
      state: Schema.optionalKey(Schema.String),
      code: Schema.optionalKey(Schema.String),
      iss: Schema.optionalKey(Schema.String),
      error: Schema.optionalKey(Schema.String)
    },
    success: Schema.Void
  }),
  HttpApiEndpoint.post("importOpenApi", "/system/connections/openapi", {
    error,
    payload: importApi,
    success: Schema.Struct({ id: uuid })
  }),
  HttpApiEndpoint.get("connections", "/system/connections", { error, success: Schema.Array(listedAccount) }),
  HttpApiEndpoint.get("connection", "/system/connections/:id", { error, params, success: listedAccount }),
  HttpApiEndpoint.get("registrations", "/system/integrations/registrations", {
    error,
    success: Schema.Array(
      Schema.Struct({ provider: Integrations.oauthProvider, callback: Schema.String, missing: names })
    )
  }),
  HttpApiEndpoint.post("oauth", "/system/connections/oauth", {
    error,
    payload: Integrations.authorize,
    success: Schema.Struct({ url: Schema.String })
  }),
  HttpApiEndpoint.get("callback", "/integrations/:provider/callback", {
    params: { provider: Integrations.oauthProvider },
    error,
    query: {
      state: Schema.optionalKey(Schema.String),
      code: Schema.optionalKey(Schema.String),
      error: Schema.optionalKey(Schema.String)
    },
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
    success: Schema.Struct({ id: uuid, health: Schema.String, checked: Schema.Int })
  }),
  HttpApiEndpoint.post("disconnect", "/system/connections/:id/disconnect", { error, params, success: connection }),
  HttpApiEndpoint.post("targets", "/system/connections/:id/targets", {
    error,
    params,
    payload: Schema.Struct({ kind: Schema.String, cursor: Schema.optionalKey(Schema.String) }),
    success: Schema.Struct({
      targets: Schema.Array(Schema.Struct({
        kind: Schema.String,
        id: Schema.String,
        label: Schema.String,
        allowedOperations: Schema.optionalKey(names)
      })),
      next: nullable
    })
  }),
  HttpApiEndpoint.get("bindings", "/system/bindings", {
    error,
    success: Schema.Array(Schema.Struct({ ...slot, allowedOperations: Schema.optionalKey(names) }))
  }),
  HttpApiEndpoint.post("setupAccount", "/system/bindings/setup", {
    error,
    payload: Schema.Struct({
      app: uuid,
      request: Schema.Union([Schema.Struct({ setup: Schema.String }), Schema.Struct({ status: uuid })])
    }),
    success: Setup
  }),
  HttpApiEndpoint.post("denySetup", "/system/bindings/setup/:id/deny", {
    params,
    error,
    success: Schema.Struct(params)
  }),
  HttpApiEndpoint.post("assign", "/system/bindings", { error, payload: Integrations.bind, success: changed }),
  HttpApiEndpoint.post("revoke", "/system/bindings/:id/revoke", {
    error,
    params,
    payload: Schema.Struct({ revision, operation: Schema.optionalKey(Schema.NonEmptyString) }),
    success: changed
  }),
  HttpApiEndpoint.get("toolPackages", "/system/tool-packages", {
    error,
    success: Schema.Array(Integrations.toolPackage)
  }),
  HttpApiEndpoint.post("proposeTools", "/system/tool-packages", {
    error,
    payload: Integrations.signedTools,
    success: Schema.Struct({ id: uuid })
  }),
  HttpApiEndpoint.post("publishTools", "/system/tool-packages/review", {
    error,
    payload: Integrations.publishTools,
    success: Schema.Struct({ id: uuid })
  }),
  HttpApiEndpoint.get("flows", "/system/tool-flows", { error, success: Integrations.flowHistory }),
  HttpApiEndpoint.post("saveFlow", "/system/tool-flows", {
    error,
    payload: Integrations.saveFlow,
    success: Schema.Struct({ id: Schema.String })
  }),
  HttpApiEndpoint.post("controlFlow", "/system/tool-flows/control", {
    error,
    payload: Integrations.controlFlow,
    success: Schema.Struct({ id: Schema.String })
  }),
  HttpApiEndpoint.get("flowInput", "/system/tool-flows/input/:id", {
    error,
    params: { id: Schema.String.check(Schema.isUUID()) },
    success: Schema.Struct({
      app: Schema.String,
      target: Schema.String,
      account: Schema.String,
      request: Integrations.invocation
    })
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
    params: { app: Schema.String },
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
      params: { id: uuid, name: Schema.String },
      success: description
    }),
    HttpApiEndpoint.post("execute", "/integrations/execute", {
      error,
      payload: Integrations.invocation,
      success: result
    }),
    HttpApiEndpoint.get("snapshot", "/integrations/syncs/:id", { error, params, success: Schema.Array(Schema.Json) })
  )
