/**
 * Server role selection after database compatibility checks.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { checkSchema } from "@envoyos/database/migrations/Runner"
import { engine, type Operations } from "@envoyos/workflows/Engine"
import { installRepair } from "@envoyos/workflows/Schedules"
import { Effect, Layer } from "effect"

import type { ServerConfig } from "./config/ServerConfig.ts"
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

    if (config.role !== "worker") yield* installRepair()
    const execution = engine(config.role, operations)

    return config.role === "all" ? platform(config).pipe(Layer.provide(execution)) : execution
  }))
