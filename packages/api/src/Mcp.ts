/**
 * Owner control plane for scoped MCP clients. The transport has its own host.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { BindingGrant } from "@envoyos/protocol/Agents"
import { Activity, Client, McpRegistration, Session } from "@envoyos/protocol/Mcp"
import { FreshSignInRequired, Malformed, Reauthorize } from "@envoyos/sdk/Errors"
import { Uuid } from "@envoyos/sdk/Identifiers"
import { Schema } from "effect"
import { HttpApiEndpoint, HttpApiGroup, OpenApi } from "effect/http-api"

import { cursorPage, operationErrors } from "./Contract.ts"
import { FreshSignIn, OwnerSession } from "./Security.ts"

const error = [...operationErrors, FreshSignInRequired, Reauthorize, Malformed]

const params = { id: Uuid }

const success = Schema.Struct(params)

/**
 * A tool, prompt, resource, skill or setup step an app exposes over MCP. EnvoyOS's own tools carry the app `system`.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const CatalogueItem = Schema.Struct({
  app: Schema.String,
  name: Schema.String,
  revision: Schema.Int,
  kind: Schema.Literals(["Tool", "Prompt", "Resource", "Skill", "Setup"]),
  access: Schema.Literals(["read", "write"]),
  description: Schema.String
})

/**
 * A pending MCP client authorization request, as the consent screen shows it.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const ConsentRequest = Schema.Struct({
  fresh: Schema.Boolean,
  clientId: Schema.String,
  name: Schema.String,
  redirect: Schema.String
})

/**
 * An integration operation an MCP client may call on one target.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const McpGrant = Schema.Struct({ ...BindingGrant.fields, app: Schema.String, client: Uuid })

/**
 * The browser receives only a validated OAuth return destination.
 *
 * @stability unstable
 * @category groups
 * @since 0.0.1
 */
export const mcp = HttpApiGroup.make("mcp").add(
  HttpApiEndpoint.get("catalogue", "/system/mcp/catalogue", {
    error,
    success: Schema.Array(CatalogueItem)
  }).annotate(OpenApi.Summary, "List the MCP tools, prompts and resources apps expose"),
  HttpApiEndpoint.get("clients", "/system/mcp/clients", { error, success: Schema.Array(Client) }).annotate(
    OpenApi.Summary,
    "List MCP clients"
  ),
  HttpApiEndpoint.get("request", "/system/mcp/requests/:request", {
    error,
    params: { request: McpRegistration.fields.request },
    success: ConsentRequest
  }).annotate(OpenApi.Summary, "Read a pending MCP client authorization request"),
  HttpApiEndpoint.post("approve", "/system/mcp/approve", {
    error,
    payload: McpRegistration,
    success: Schema.Struct({ redirect: Schema.String })
  }).middleware(FreshSignIn).annotate(OpenApi.Summary, "Approve an MCP client authorization request"),
  HttpApiEndpoint.post("deny", "/system/mcp/deny", {
    error,
    payload: Schema.Struct({ request: McpRegistration.fields.request }),
    success: Schema.Struct({ redirect: Schema.String })
  }).annotate(OpenApi.Summary, "Deny an MCP client authorization request"),
  HttpApiEndpoint.post("changes", "/system/mcp/clients/:id/changes", {
    error,
    params,
    payload: Schema.Struct({ changes: McpRegistration.fields.changes }),
    success
  }).annotate(OpenApi.Summary, "Let an MCP client make changes on its own, or make it ask first"),
  HttpApiEndpoint.post("revoke", "/system/mcp/clients/:id/revoke", { error, params, success }).annotate(
    OpenApi.Summary,
    "Revoke an MCP client"
  ),
  HttpApiEndpoint.get("grants", "/system/mcp/grants", {
    error,
    success: Schema.Array(McpGrant)
  }).annotate(OpenApi.Summary, "List MCP grants"),
  HttpApiEndpoint.get("sessions", "/system/mcp/sessions", {
    error,
    query: { before: Schema.optionalKey(Uuid) },
    success: cursorPage(Session)
  }).annotate(OpenApi.Summary, "List MCP sessions, 100 per page, newest first"),
  HttpApiEndpoint.post("close", "/system/mcp/sessions/:id/close", { error, params, success }).annotate(
    OpenApi.Summary,
    "Close an MCP session"
  ),
  HttpApiEndpoint.get("history", "/system/mcp/invocations", {
    error,
    query: { before: Schema.optionalKey(Uuid) },
    success: cursorPage(Activity)
  }).annotate(OpenApi.Summary, "List MCP invocations, 100 per page, newest first")
).middleware(OwnerSession).annotate(OpenApi.Description, "Send the __Host-system session cookie, and x-csrf on POST.")
