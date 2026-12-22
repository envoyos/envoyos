/**
 * The `agents` group: agents and their runs. Reads answer from the world through `agentsFixtures`, so the encode
 * test checks what is served. An endpoint the world does not cover yet dies with `unsimulated`; the route test
 * reports it. Endpoints are grouped by the domain that simulates them.
 * @stability unstable
 * @since 0.0.1
 */
import type { agents } from "@envoyos/api/Agents"
import { EnvoyosApi } from "@envoyos/client/Atoms"
import type * as Testing from "@envoyos/preview/Testing"
import { unsimulated } from "@envoyos/preview/Transport"
import { HttpApiBuilder } from "effect/http-api"

import type { World } from "../world/World.ts"

/**
 * What each simulated read of `agents` serves, built from the world.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export const agentsFixtures = {
  agents: {}
} satisfies Testing.Fixtures<typeof agents, World>

/**
 * The `agents` handlers.
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const agentsGroup = HttpApiBuilder.group(EnvoyosApi, "agents", (handlers) =>
  handlers.handleAll({
    // Domain C: observability, intelligence and connections
    setup: () => unsimulated("agents", "setup"),
    list: () => unsimulated("agents", "list"),
    configure: () => unsimulated("agents", "configure"),
    revoke: () => unsimulated("agents", "revoke"),
    stop: () => unsimulated("agents", "stop"),
    history: () => unsimulated("agents", "history"),
    inspect: () => unsimulated("agents", "inspect"),
    cancel: () => unsimulated("agents", "cancel")
  }))
