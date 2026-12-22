/**
 * The `telemetry` group: telemetry readings, logs and traces. Reads answer from the world through `telemetryFixtures`, so the encode
 * test checks what is served. An endpoint the world does not cover yet dies with `unsimulated`; the route test
 * reports it. Endpoints are grouped by the domain that simulates them.
 * @stability unstable
 * @since 0.0.1
 */
import type { telemetry } from "@envoyos/api/Telemetry"
import { EnvoyosApi } from "@envoyos/client/Atoms"
import * as Store from "@envoyos/preview/Store"
import type * as Testing from "@envoyos/preview/Testing"
import { unsimulated } from "@envoyos/preview/Transport"
import { Effect } from "effect"
import { HttpApiBuilder } from "effect/http-api"

import type { World } from "../world/World.ts"

const world = Store.read<World>()

/**
 * What each simulated read of `telemetry` serves, built from the world.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export const telemetryFixtures = {
  telemetry: {
    // Domain C: observability, intelligence and connections
    readings: (world) => Object.fromEntries(world.observability.readings.map((reading) => [reading.panel, reading]))
  }
} satisfies Testing.Fixtures<typeof telemetry, World>

/**
 * The `telemetry` handlers.
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const telemetryGroup = HttpApiBuilder.group(EnvoyosApi, "telemetry", (handlers) =>
  handlers.handleAll({
    // Domain C: observability, intelligence and connections
    delivery: () => unsimulated("telemetry", "delivery"),
    readings: ({ query }) =>
      Effect.map(world, (current) => {
        const served = telemetryFixtures.telemetry.readings(current)

        // A panel the world has no reading for answers as one the server could not read.
        return Object.fromEntries(
          query.panels.map((panel) => [panel, served[panel] ?? { freshness: "unavailable" as const }])
        )
      }),
    overview: () => unsimulated("telemetry", "overview"),
    health: () => unsimulated("telemetry", "health"),
    applications: () => unsimulated("telemetry", "applications"),
    infrastructure: () => unsimulated("telemetry", "infrastructure"),
    database: () => unsimulated("telemetry", "database"),
    cache: () => unsimulated("telemetry", "cache"),
    storage: () => unsimulated("telemetry", "storage"),
    workflows: () => unsimulated("telemetry", "workflows"),
    events: () => unsimulated("telemetry", "events"),
    integrations: () => unsimulated("telemetry", "integrations"),
    ai: () => unsimulated("telemetry", "ai"),
    agents: () => unsimulated("telemetry", "agents"),
    mcp: () => unsimulated("telemetry", "mcp"),
    errors: () => unsimulated("telemetry", "errors"),
    notifications: () => unsimulated("telemetry", "notifications"),
    authentication: () => unsimulated("telemetry", "authentication"),
    browser: () => unsimulated("telemetry", "browser"),
    telemetry: () => unsimulated("telemetry", "telemetry"),
    logs: () => unsimulated("telemetry", "logs"),
    traces: () => unsimulated("telemetry", "traces"),
    trace: () => unsimulated("telemetry", "trace")
  }))
