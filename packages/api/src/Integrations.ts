/**
 * Typed connection management, operation discovery, approval, execution and sync.
 *
 * @stability unstable
 * @since 0.0.1
 */
import * as Integrations from "@envoyos/protocol/Integrations"
import { importApi } from "@envoyos/protocol/OpenApi"
import { apiSignIn, discovery, OAuthClientMetadata, providerSetup } from "@envoyos/protocol/OpenApiOAuth"
import { Preview, Receipt, Setup } from "@envoyos/sdk/Connections"
import { FreshSignInRequired, Malformed, Reauthorize } from "@envoyos/sdk/Errors"
import { BindingId, Uuid } from "@envoyos/sdk/Identifiers"
import { Schema } from "effect"
import { HttpApiEndpoint, HttpApiGroup, OpenApi } from "effect/http-api"

import { operationErrors } from "./Contract.ts"
import { OwnerSession, Public, Surface } from "./Security.ts"

const nullable = Schema.NullOr(Schema.String)

const timestamp = Schema.NullOr(Schema.Int)

const names = Schema.Array(Schema.String)

const params = { id: Uuid }

const query = { q: Schema.optionalKey(Schema.String) }

const error = [...operationErrors, FreshSignInRequired, Reauthorize, Malformed]

const revision = Schema.Int.check(Schema.isGreaterThan(0))

const connection = Schema.Struct({
  id: Uuid,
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
  id: Uuid,
  app: Schema.String,
  slot: Schema.String,
  environment: Integrations.environment,
  connection: Uuid,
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

const schemaDocument = Schema.JsonObject.annotate({ description: "Open by design: a JSON Schema document." })

const description = Schema.Struct({ name: Schema.String, input: schemaDocument, output: schemaDocument })

// The owner view keeps a plain ID until the receipt column carries the branded type.
const receipt = Schema.Struct({
  ...Receipt.fields,
  id: Uuid,
  app: Schema.String,
  binding: BindingId,
  connection: Uuid,
  revision,
  operation: Schema.String,
  target: Schema.String,
  source: Schema.String,
  digest: Schema.String,
  started: Schema.Int,
  updated: Schema.Int,
  trace: Schema.String,
  attempts: Schema.Int,
  approvedBy: Schema.NullOr(Uuid)
})

const result = Schema.Struct({
  receipt,
  data: Schema.Json.annotate({ description: "Open by design: the provider data the operation projects." }),
  next: nullable
})

const sync = Schema.Struct({
  id: Uuid,
  binding: BindingId,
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
 * Owner operations on the central API host. The OAuth callbacks are in {@link integrationCallbacks}.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const integrations = HttpApiGroup.make("integrations").add(
  HttpApiEndpoint.get("providers", "/system/integrations/providers", {
    error,
    success: Schema.Array(Schema.Struct({ id: Schema.String, authentication: names, targets: names }))
  }).annotate(OpenApi.Summary, "List supported providers and their authentication methods"),
  HttpApiEndpoint.get("operations", "/system/integrations/operations", { error, query, success: catalogue }).annotate(
    OpenApi.Summary,
    "Search the operation catalogue"
  ),
  HttpApiEndpoint.get("describe", "/system/integrations/operations/:name", {
    error,
    params: { name: Schema.String },
    success: description
  }).annotate(OpenApi.Summary, "Describe an operation's input and output schemas"),
  HttpApiEndpoint.post("previewOperation", "/system/integrations/:app/preview", {
    error,
    params: { app: Schema.String },
    payload: Integrations.invocation,
    success: Preview
  }).annotate(OpenApi.Summary, "Preview an operation before it runs"),
  HttpApiEndpoint.post("resumeOperation", "/system/integrations/:app/resume", {
    error,
    params: { app: Schema.String },
    payload: Schema.Struct({ binding: BindingId, receipt: Uuid }),
    success: result
  }).annotate(OpenApi.Summary, "Resume an approved operation from its receipt"),
  HttpApiEndpoint.post("testOperation", "/system/integrations/:app/execute", {
    error,
    params: { app: Schema.String },
    payload: Integrations.invocation,
    success: result
  }).annotate(OpenApi.Summary, "Run an operation with an application's grants")
    .annotate(
      OpenApi.Description,
      "Runs with the application's grants. A write returns a pending receipt. Review, approve and resend the identical request."
    ),
  HttpApiEndpoint.post("discoverApi", "/system/connections/openapi/discovery", {
    error,
    payload: discovery,
    success: providerSetup
  }).annotate(OpenApi.Summary, "Discover the OAuth setup of an imported API"),
  HttpApiEndpoint.post("authorizeApi", "/system/connections/openapi/authorize", {
    error,
    payload: apiSignIn,
    success: Schema.Struct({ url: Schema.String })
  }).annotate(OpenApi.Summary, "Start OAuth sign-in for an imported API"),
  HttpApiEndpoint.post("importOpenApi", "/system/connections/openapi", {
    error,
    payload: importApi,
    success: Schema.Struct({ id: Uuid })
  }).annotate(OpenApi.Summary, "Import an OpenAPI document as a connection"),
  HttpApiEndpoint.get("connections", "/system/connections", { error, success: Schema.Array(listedAccount) }).annotate(
    OpenApi.Summary,
    "List connected provider accounts"
  ),
  HttpApiEndpoint.get("connection", "/system/connections/:id", { error, params, success: listedAccount }).annotate(
    OpenApi.Summary,
    "Read one connected provider account"
  ),
  HttpApiEndpoint.get("registrations", "/system/integrations/registrations", {
    error,
    success: Schema.Array(
      Schema.Struct({ provider: Integrations.oauthProvider, callback: Schema.String, missing: names })
    )
  }).annotate(OpenApi.Summary, "List OAuth provider registrations and missing settings"),
  HttpApiEndpoint.post("oauth", "/system/connections/oauth", {
    error,
    payload: Integrations.authorize,
    success: Schema.Struct({ url: Schema.String })
  }).annotate(OpenApi.Summary, "Start OAuth sign-in for a provider account"),
  HttpApiEndpoint.post("workspace", "/system/connections/workspace", { error, success: connection }).annotate(
    OpenApi.Summary,
    "Connect the local workspace identity"
  ),
  HttpApiEndpoint.post("token", "/system/connections/token", {
    error,
    payload: Integrations.tokenConnection,
    success: connection
  }).annotate(OpenApi.Summary, "Connect a provider account with an access token"),
  HttpApiEndpoint.post("posthog", "/system/connections/posthog", {
    error,
    payload: Integrations.posthog,
    success: connection
  }).annotate(OpenApi.Summary, "Connect a PostHog project with an API key"),
  HttpApiEndpoint.post("label", "/system/connections/:id/label", {
    error,
    params,
    payload: Integrations.rename,
    success: connection
  }).annotate(OpenApi.Summary, "Rename a connected account"),
  HttpApiEndpoint.post("test", "/system/connections/:id/test", {
    error,
    params,
    success: Schema.Struct({ id: Uuid, health: Schema.String, checked: Schema.Int })
  }).annotate(OpenApi.Summary, "Check the health of a connected account"),
  HttpApiEndpoint.post("disconnect", "/system/connections/:id/disconnect", { error, params, success: connection })
    .annotate(OpenApi.Summary, "Disconnect a provider account"),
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
  }).annotate(OpenApi.Summary, "List one page of targets an account can reach"),
  HttpApiEndpoint.get("bindings", "/system/bindings", {
    error,
    success: Schema.Array(Schema.Struct({ ...slot, allowedOperations: Schema.optionalKey(names) }))
  }).annotate(OpenApi.Summary, "List application bindings and their granted operations"),
  HttpApiEndpoint.post("setupAccount", "/system/bindings/setup", {
    error,
    payload: Schema.Struct({
      app: Uuid,
      request: Schema.Union([Schema.Struct({ setup: Schema.String }), Schema.Struct({ status: Uuid })])
    }),
    success: Setup
  }).annotate(OpenApi.Summary, "Request or check an application's account setup"),
  HttpApiEndpoint.post("denySetup", "/system/bindings/setup/:id/deny", {
    params,
    error,
    success: Schema.Struct(params)
  }).annotate(OpenApi.Summary, "Deny an application's account setup request"),
  HttpApiEndpoint.post("assign", "/system/bindings", { error, payload: Integrations.bind, success: changed }).annotate(
    OpenApi.Summary,
    "Bind a connected account to an application slot"
  ),
  HttpApiEndpoint.post("revoke", "/system/bindings/:id/revoke", {
    error,
    params: { id: BindingId },
    payload: Schema.Struct({ revision, operation: Schema.optionalKey(Schema.NonEmptyString) }),
    success: changed
  }).annotate(OpenApi.Summary, "Revoke a binding or one of its operations"),
  HttpApiEndpoint.get("toolPackages", "/system/tool-packages", {
    error,
    success: Schema.Array(Integrations.toolPackage)
  }).annotate(OpenApi.Summary, "List tool packages"),
  HttpApiEndpoint.post("proposeTools", "/system/tool-packages", {
    error,
    payload: Integrations.signedTools,
    success: Schema.Struct({ id: Uuid })
  }).annotate(OpenApi.Summary, "Propose a signed tool package"),
  HttpApiEndpoint.post("publishTools", "/system/tool-packages/review", {
    error,
    payload: Integrations.publishTools,
    success: Schema.Struct({ id: Uuid })
  }).annotate(OpenApi.Summary, "Activate or retire a tool package release"),
  HttpApiEndpoint.get("flows", "/system/tool-flows", { error, success: Integrations.flowHistory }).annotate(
    OpenApi.Summary,
    "List saved tool flows"
  ),
  HttpApiEndpoint.post("saveFlow", "/system/tool-flows", {
    error,
    payload: Integrations.saveFlow,
    success: Schema.Struct({ id: Schema.String })
  }).annotate(OpenApi.Summary, "Save a tool flow from approved receipts"),
  HttpApiEndpoint.post("controlFlow", "/system/tool-flows/control", {
    error,
    payload: Integrations.controlFlow,
    success: Schema.Struct({ id: Schema.String })
  }).annotate(OpenApi.Summary, "Run, pause, enable or delete a tool flow"),
  HttpApiEndpoint.get("flowInput", "/system/tool-flows/input/:id", {
    error,
    params: { id: Uuid },
    success: Schema.Struct({
      app: Schema.String,
      target: Schema.String,
      account: Schema.String,
      request: Integrations.invocation
    })
  }).annotate(OpenApi.Summary, "Read the input of a receipt for a tool flow"),
  HttpApiEndpoint.get("history", "/system/executions", { error, success: Schema.Array(receipt) }).annotate(
    OpenApi.Summary,
    "List operation receipts"
  ),
  HttpApiEndpoint.get("execution", "/system/executions/:id", { error, params, success: receipt }).annotate(
    OpenApi.Summary,
    "Read one operation receipt"
  ),
  HttpApiEndpoint.get("review", "/system/executions/:id/review", {
    error,
    params,
    success: Schema.Struct({ receipt, request: Integrations.invocation })
  }).annotate(OpenApi.Summary, "Review the pending request of an operation receipt"),
  HttpApiEndpoint.post("decide", "/system/executions/:id/decision", {
    error,
    params,
    payload: Integrations.decision,
    success: receipt
  }).annotate(OpenApi.Summary, "Approve or reject a pending operation"),
  HttpApiEndpoint.get("syncs", "/system/syncs", { error, success: Schema.Array(sync) }).annotate(
    OpenApi.Summary,
    "List scheduled syncs"
  ),
  HttpApiEndpoint.post("schedule", "/system/syncs/:app", {
    error,
    params: { app: Schema.String },
    payload: Integrations.schedule,
    success: sync
  }).annotate(OpenApi.Summary, "Schedule a sync for an application binding"),
  HttpApiEndpoint.post("change", "/system/syncs/:id/change", {
    error,
    params,
    payload: Schema.Struct({ action: Schema.Literals(["pause", "refresh"]) }),
    success: sync
  }).annotate(OpenApi.Summary, "Pause or refresh a sync")
).middleware(OwnerSession).annotate(OpenApi.Description, "Send the __Host-system session cookie, and x-csrf on POST.")

/**
 * The public OAuth endpoints a provider or an imported API calls. The callbacks read no session: the one-use state
 * names the owner, and every outcome redirects to the Console accounts page with a fixed result code.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const integrationCallbacks = HttpApiGroup.make("integrationCallbacks").add(
  HttpApiEndpoint.get("apiClient", "/integrations/openapi/:key/client.json", {
    params: { key: Schema.String.check(Schema.isPattern(/^[a-zA-Z0-9_-]{43}$/)) },
    success: OAuthClientMetadata
  }).annotate(OpenApi.Summary, "Read the OAuth client metadata of an imported API"),
  HttpApiEndpoint.get("apiCallback", "/integrations/openapi/:key/callback", {
    params: { key: Schema.String },
    query: {
      state: Schema.optionalKey(Schema.String),
      code: Schema.optionalKey(Schema.String),
      iss: Schema.optionalKey(Schema.String),
      error: Schema.optionalKey(Schema.String)
    },
    success: Schema.Void
  }).annotate(OpenApi.Summary, "Complete OAuth sign-in for an imported API"),
  HttpApiEndpoint.get("callback", "/integrations/:provider/callback", {
    params: { provider: Integrations.oauthProvider },
    query: {
      state: Schema.optionalKey(Schema.String),
      code: Schema.optionalKey(Schema.String),
      error: Schema.optionalKey(Schema.String)
    },
    success: Schema.Void
  }).annotate(OpenApi.Summary, "Complete OAuth sign-in for a provider account")
).middleware(Public)

/**
 * Bindings and operations for one registered application under `/<app>/integrations`. An app can discover only its
 * own active bindings and granted operations. Only the owner's session for that app is admitted.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const forApplication = <const App extends string>(app: App) =>
  HttpApiGroup.make(`integrations:${app}`).add(
    HttpApiEndpoint.get("bindings", "/integrations", { error, success: slots }).annotate(
      OpenApi.Summary,
      "List the application's active bindings"
    ),
    HttpApiEndpoint.get("operations", "/integrations/:id/operations", { error, query, params, success: catalogue })
      .annotate(OpenApi.Summary, "Search the operations a binding grants"),
    HttpApiEndpoint.get("describe", "/integrations/:id/operations/:name", {
      error,
      params: { id: Uuid, name: Schema.String },
      success: description
    }).annotate(OpenApi.Summary, "Describe a granted operation's input and output schemas"),
    HttpApiEndpoint.post("execute", "/integrations/execute", {
      error,
      payload: Integrations.invocation,
      success: result
    }).annotate(OpenApi.Summary, "Run an operation through one of the application's bindings"),
    HttpApiEndpoint.get("snapshot", "/integrations/syncs/:id", {
      error,
      params,
      success: Schema.Array(Schema.Json.annotate({ description: "Open by design: one page the provider returned." }))
    }).annotate(OpenApi.Summary, "Read the last complete snapshot of a sync")
  )
    .prefix(`/${app}`)
    .middleware(OwnerSession)
    .annotate(Surface, app)
    .annotate(OpenApi.Description, `Send the __Host-${app} session cookie, and x-csrf on POST.`)
