/**
 * The `events` group: events, their subscribers and the automation rules. Reads answer from the world through `eventsFixtures`, so the encode
 * test checks what is served. An endpoint the world does not cover yet dies with `unsimulated`; the route test
 * reports it. Endpoints are grouped by the domain that simulates them.
 * @stability unstable
 * @since 0.0.1
 */
import type { events } from "@envoyos/api/Events"
import { EnvoyosApi } from "@envoyos/client/Atoms"
import type * as Testing from "@envoyos/preview/Testing"
import { unsimulated } from "@envoyos/preview/Transport"
import { HttpApiBuilder } from "effect/http-api"

import type { World } from "../world/World.ts"

/**
 * What each simulated read of `events` serves, built from the world.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export const eventsFixtures = {
  events: {}
} satisfies Testing.Fixtures<typeof events, World>

/**
 * The `events` handlers.
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const eventsGroup = HttpApiBuilder.group(EnvoyosApi, "events", (handlers) =>
  handlers.handleAll({
    // Domain B: execution, activity, access and data
    rules: () => unsimulated("events", "rules"),
    changeRule: () => unsimulated("events", "changeRule"),
    list: () => unsimulated("events", "list"),
    catalogue: () => unsimulated("events", "catalogue"),
    failures: () => unsimulated("events", "failures"),
    subscribers: () => unsimulated("events", "subscribers"),
    configure: () => unsimulated("events", "configure"),
    audit: () => unsimulated("events", "audit"),
    inspect: () => unsimulated("events", "inspect"),
    deliveries: () => unsimulated("events", "deliveries"),
    attempts: () => unsimulated("events", "attempts"),
    replay: () => unsimulated("events", "replay")
  }))
