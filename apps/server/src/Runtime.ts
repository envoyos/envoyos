/**
 * Server role selection after database compatibility checks.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { purge } from "@envoyos/agents/library/Memory"
import { agents } from "@envoyos/agents/Runner"
import { checkSchema } from "@envoyos/database/migrations/Runner"
import { observeApplications } from "@envoyos/events/Applications"
import { sweep } from "@envoyos/integrations/Executions"
import { probe } from "@envoyos/integrations/Health"
import * as Sync from "@envoyos/integrations/Sync"
import * as Outgoing from "@envoyos/integrations/webhooks/Outgoing"
import * as Notifications from "@envoyos/notifications/Dispatcher"
import { engine, type Operations } from "@envoyos/workflows/Engine"
import { installRepair } from "@envoyos/workflows/Schedules"
import { Effect, Layer } from "effect"

import type { ServerConfig } from "./config/ServerConfig.ts"
import { pump } from "./modules/events/Dispatch.ts"
import { LiveUpdates } from "./modules/live/LiveUpdates.ts"
import { platform } from "./Platform.ts"

const poll = <A, E, R>(name: string, work: Effect.Effect<A, E, R>, seconds = 2) =>
  work.pipe(
    Effect.withSpan(name),
    Effect.catchCause(() => Effect.logError(name + " failed")),
    Effect.andThen(Effect.sleep(seconds * 1000)),
    Effect.forever,
    Effect.forkScoped
  )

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

    const apps = config.apps.map((app) => app.id)

    if (config.role !== "worker") {
      yield* installRepair()
      yield* observeApplications(apps)

      yield* poll("Memory.expire", purge, 60)
      yield* poll("Integrations.sync", Sync.tick(apps))
      yield* poll("Integrations.recover", sweep, 60)
      yield* poll("Integrations.health", probe(apps), 60)
      yield* poll("Webhooks.deliver", Outgoing.tick)
      yield* poll("Notifications.deliver", Notifications.tick)
      yield* Effect.forkScoped(pump(apps, yield* LiveUpdates))
    }

    const execution = engine(config.role, operations, agents(config.role, apps))

    return config.role === "all" ? platform(config).pipe(Layer.provide(execution)) : execution
  }))
