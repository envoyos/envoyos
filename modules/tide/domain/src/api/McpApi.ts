/**
 * @since 0.0.1
 */
import * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint"
import * as HttpApiGroup from "effect/http-api/HttpApiGroup"
import * as Schema from "effect/Schema"
import { Authentication } from "../Auth.ts"
import { Forbidden } from "../Errors.ts"

/**
 * The shared endpoint and client configuration. Replace the placeholder with the one-time token from Console.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export class McpConfig extends Schema.Class<McpConfig>("@envoyos/tide-domain/api/McpApi/McpConfig")({
  url: Schema.String,
  config: Schema.Record(Schema.String, Schema.Unknown),
  scopes: Schema.Struct({ agent: Schema.Array(Schema.String), readOnly: Schema.Array(Schema.String) })
}) {}

/**
 * The agent's connection settings, for the web app's settings page (a browser session only).
 *
 * @stability unstable
 * @category groups
 * @since 0.0.1
 */
export class McpApi extends HttpApiGroup.make("mcp").add(
  HttpApiEndpoint.get("config", "/mcp/config", { success: McpConfig, error: Forbidden })
).middleware(Authentication) {}
