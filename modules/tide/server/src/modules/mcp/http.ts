import { TideApi } from "@envoyos/tide-domain/Api"
import { McpConfig } from "@envoyos/tide-domain/api/McpApi"
import * as Effect from "effect/Effect"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import { AppConfig } from "../../config/AppConfig.ts"
import { requireSession } from "../auth/Authentication.ts"

/**
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const McpHandlers = HttpApiBuilder.group(
  TideApi,
  "mcp",
  Effect.fn(function*(handlers) {
    const config = yield* AppConfig
    const endpoint = new URL("/mcp", config.publicOrigin)
    endpoint.hostname = endpoint.hostname.replace(/^tide\./, "mcp.")
    const url = endpoint.href

    return handlers.handleAll({
      config: Effect.fn(function*() {
        yield* requireSession
        return new McpConfig({
          url,
          config: {
            mcpServers: {
              workspace: { type: "http", url, headers: { Authorization: "Bearer <workspace MCP token>" } }
            }
          },
          scopes: { agent: ["read", "write"], readOnly: ["read"] }
        })
      })
    })
  })
)
