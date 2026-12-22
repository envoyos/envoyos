/**
 * The `mcp` group: MCP clients, grants and sessions. Reads answer from the world through `mcpFixtures`, so the encode
 * test checks what is served. An endpoint the world does not cover yet dies with `unsimulated`; the route test
 * reports it. Endpoints are grouped by the domain that simulates them.
 * @stability unstable
 * @since 0.0.1
 */
import type { mcp } from "@envoyos/api/Mcp"
import { EnvoyosApi } from "@envoyos/client/Atoms"
import type * as Testing from "@envoyos/preview/Testing"
import { unsimulated } from "@envoyos/preview/Transport"
import { HttpApiBuilder } from "effect/http-api"

import type { World } from "../world/World.ts"

/**
 * What each simulated read of `mcp` serves, built from the world.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export const mcpFixtures = {
  mcp: {}
} satisfies Testing.Fixtures<typeof mcp, World>

/**
 * The `mcp` handlers.
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const mcpGroup = HttpApiBuilder.group(EnvoyosApi, "mcp", (handlers) =>
  handlers.handleAll({
    // Domain C: observability, intelligence and connections
    catalogue: () => unsimulated("mcp", "catalogue"),
    clients: () => unsimulated("mcp", "clients"),
    request: () => unsimulated("mcp", "request"),
    approve: () => unsimulated("mcp", "approve"),
    deny: () => unsimulated("mcp", "deny"),
    revoke: () => unsimulated("mcp", "revoke"),
    grants: () => unsimulated("mcp", "grants"),
    sessions: () => unsimulated("mcp", "sessions"),
    close: () => unsimulated("mcp", "close"),
    history: () => unsimulated("mcp", "history")
  }))
