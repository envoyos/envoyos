/**
 * Server role selection after database compatibility checks.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { checkSchema } from "@envoyos/database/migrations/Runner"
import { observeApplications } from "@envoyos/events/Applications"
import { engine, type Operations } from "@envoyos/workflows/Engine"
import { installRepair } from "@envoyos/workflows/Schedules"
import { Effect, Layer } from "effect"

import type { ServerConfig } from "./config/ServerConfig.ts"
import { pump } from "./modules/events/Dispatch.ts"
import { LiveUpdates } from "./modules/live/LiveUpdates.ts"
import { platform } from "./Platform.ts"

/**
 * Starts the configured API and execution roles after schema verification.
 *
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const runtime = (config: ServerConfig, operations: Operations) =>
  Layer.unwrap(Effect.gen(function*() {
    yield* checkSchema(config.fixtures)
    if (config.role === "api") return platform(config)

    if (config.role !== "worker") {
      yield* installRepair()
      yield* observeApplications(config.apps.map((app) => app.id))
      yield* Effect.forkScoped(pump(config.apps.map((app) => app.id), yield* LiveUpdates))
    }
    const execution = engine(config.role, operations)

    return config.role === "all" ? platform(config).pipe(Layer.provide(execution)) : execution
  }))
