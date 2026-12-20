/**
 * Server role selection after database compatibility checks.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { agents } from "@envoyos/agents/Runner"
import { checkSchema } from "@envoyos/database/migrations/Runner"
import { Wakeups } from "@envoyos/database/Wakeups"
import { initializeSetup } from "@envoyos/identity/passkeys/Setup"
import { platformBot, platformWebhook } from "@envoyos/notifications/Bot"
import { admit } from "@envoyos/recovery/restore/Isolation"
import { engine, type Execute } from "@envoyos/workflows/Engine"
import { Effect, Layer, Queue } from "effect"
import { FetchHttpClient } from "effect/http"

import { executionSettings } from "./config/ExecutionSettings.ts"
import type { ServerConfig } from "./config/ServerConfig.ts"
import { workerDispatch } from "./modules/workflows/Availability.ts"
import { idleTimeout, platform } from "./Platform.ts"
import { poolMetrics } from "./platform/PoolMetrics.ts"
import { scheduler } from "./roles/Scheduler.ts"

/**
 * Starts the configured API and execution roles after schema verification.
 *
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const runtime = <ExecuteError>(config: ServerConfig, execute: Execute<ExecuteError>) =>
  Layer.unwrap(Effect.gen(function*() {
    yield* checkSchema(config.fixtures)

    yield* admit(config.role === "recovery")

    if (config.role === "recovery") return Layer.merge(platform(config), poolMetrics)
    if (config.role === "api" || config.role === "all") yield* initializeSetup

    const apps = config.apps.map((app) => app.id)
    const webhook = platformWebhook("https://api." + config.domain + config.suffix).pipe(
      Layer.provide(FetchHttpClient.layer)
    )

    const settings = yield* executionSettings
    const wakeups = settings.schedulerNotifications ? Wakeups.layer : Wakeups.disabled

    // A parked claim pulses well inside the socket idle timeout, so neither the server nor a proxy closes it.
    const workers = workerDispatch({
      hold: settings.workerClaimHoldMs,
      keepalive: Math.min(20000, Math.floor((yield* idleTimeout) / 2))
    })

    // Parked worker claims wake on `worker:<app>`. The database stays the source of truth for every claim.
    const claims = Layer.effectDiscard(Effect.gen(function*() {
      const payloads = yield* (yield* Wakeups).subscribe("worker")

      yield* Queue.take(payloads).pipe(
        Effect.flatMap((payload) => workers.wake(payload.slice("worker:".length))),
        Effect.forever,
        Effect.forkScoped
      )
    }))

    const api = Layer.merge(platform(config, webhook, workers), claims)

    if (config.role === "api") return Layer.mergeAll(api, poolMetrics).pipe(Layer.provide(wakeups))

    const execution = engine(
      config.role,
      execute,
      Layer.merge(agents(config.role, apps), config.role === "worker" ? Layer.empty : scheduler(config, settings)),
      settings.workerPollMs
    )

    const bot = config.role === "worker"
      ? Layer.empty
      : platformBot.pipe(Layer.provide(FetchHttpClient.layer))

    return Layer.mergeAll(bot, config.role === "all" ? api : Layer.empty, poolMetrics).pipe(
      Layer.provide(execution),
      Layer.provide(wakeups)
    )
  }))
