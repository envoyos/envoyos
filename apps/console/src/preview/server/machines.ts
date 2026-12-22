/**
 * The `machines` group: worker machines. Reads answer from the world through `machinesFixtures`, so the encode
 * test checks what is served. An endpoint the world does not cover yet dies with `unsimulated`; the route test
 * reports it. Endpoints are grouped by the domain that simulates them.
 * @stability unstable
 * @since 0.0.1
 */
import type { machines } from "@envoyos/api/Machines"
import { EnvoyosApi } from "@envoyos/client/Atoms"
import type * as Testing from "@envoyos/preview/Testing"
import { unsimulated } from "@envoyos/preview/Transport"
import { HttpApiBuilder } from "effect/http-api"

import type { World } from "../world/World.ts"

/**
 * What each simulated read of `machines` serves, built from the world.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export const machinesFixtures = {
  machines: {}
} satisfies Testing.Fixtures<typeof machines, World>

/**
 * The `machines` handlers.
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const machinesGroup = HttpApiBuilder.group(EnvoyosApi, "machines", (handlers) =>
  handlers.handleAll({
    // Domain A: platform, settings and overview
    list: () => unsimulated("machines", "list"),
    inspect: () => unsimulated("machines", "inspect"),
    configure: () => unsimulated("machines", "configure"),
    drain: () => unsimulated("machines", "drain"),
    revoke: () => unsimulated("machines", "revoke")
  }))
