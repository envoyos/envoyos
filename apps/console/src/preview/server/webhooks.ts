/**
 * The `webhooks` group: webhook endpoints and deliveries. Reads answer from the world through `webhooksFixtures`, so the encode
 * test checks what is served. An endpoint the world does not cover yet dies with `unsimulated`; the route test
 * reports it. Endpoints are grouped by the domain that simulates them.
 * @stability unstable
 * @since 0.0.1
 */
import type { webhooks } from "@envoyos/api/Webhooks"
import { EnvoyosApi } from "@envoyos/client/Atoms"
import type * as Testing from "@envoyos/preview/Testing"
import { unsimulated } from "@envoyos/preview/Transport"
import { HttpApiBuilder } from "effect/http-api"

import type { World } from "../world/World.ts"

/**
 * What each simulated read of `webhooks` serves, built from the world.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export const webhooksFixtures = {
  webhooks: {}
} satisfies Testing.Fixtures<typeof webhooks, World>

/**
 * The `webhooks` handlers.
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const webhooksGroup = HttpApiBuilder.group(EnvoyosApi, "webhooks", (handlers) =>
  handlers.handleAll({
    // Domain C: observability, intelligence and connections
    list: () => unsimulated("webhooks", "list"),
    create: () => unsimulated("webhooks", "create"),
    configure: () => unsimulated("webhooks", "configure"),
    rotate: () => unsimulated("webhooks", "rotate"),
    history: () => unsimulated("webhooks", "history"),
    replay: () => unsimulated("webhooks", "replay")
  }))
