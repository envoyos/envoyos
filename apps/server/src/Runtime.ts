/**
 * Server role selection after database compatibility checks.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { checkSchema } from "@envoyos/database/migrations/Runner"
import { Wakeups } from "@envoyos/database/Wakeups"
import { initializeSetup } from "@envoyos/identity/passkeys/Setup"
import { announceSetup } from "@envoyos/identity/passkeys/SetupLink"
import { platformBot, platformWebhook } from "@envoyos/notifications/Bot"
import { admit } from "@envoyos/recovery/restore/Isolation"
import type { StorageProvider } from "@envoyos/storage/provider/StorageProvider"
import { Effect, Layer, Queue } from "effect"

import { executionSettings } from "./config/ExecutionSettings.ts"
import { HttpSettings } from "./config/HttpSettings.ts"
import type { ServerConfig } from "./config/ServerConfig.ts"
import { AccessRevocations } from "./modules/identity/AccessRevocations.ts"
import { workerDispatch } from "./modules/workflows/Availability.ts"
import { poolMetrics } from "./platform/PoolMetrics.ts"

/**
 * Starts the configured API and execution roles after schema verification. Each role's modules load only when that
 * role runs, so a worker never loads the HTTP API and an API process never loads the workflow engine.
 *
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const runtime = (config: ServerConfig, storage: StorageProvider["Service"]) =>
  Layer.unwrap(Effect.gen(function*() {
    yield* checkSchema(config.fixtures)

    yield* admit(config.role === "recovery")

    if (config.role === "recovery") {
      const { recovery } = yield* Effect.promise(() => import("./roles/Recovery.ts"))
      return recovery(config)
    }
    if (config.role === "api" || config.role === "all") yield* initializeSetup

    const settings = yield* executionSettings
    const wakeups = settings.schedulerNotifications ? Wakeups.layer : Wakeups.disabled

    const serving = Effect.gen(function*() {
      const { platform } = yield* Effect.promise(() => import("./Platform.ts"))
      const { wakeInstallation } = yield* Effect.promise(() => import("./modules/system/Agent.ts"))
      const webhook = platformWebhook("https://api." + config.domain + config.suffix)

      // A parked claim pulses well inside the socket idle timeout, so neither the server nor a proxy closes it.
      const workers = workerDispatch({
        hold: settings.workerClaimHoldMs,
        keepalive: Math.min(20000, Math.floor((yield* HttpSettings).idleTimeout / 2))
      })

      // Parked worker claims wake on `worker:<app>`. The database stays the source of truth for every claim. With no
      // parked claim here the app may sleep, so the hint becomes a wake marker for the host agent.
      const claims = Layer.effectDiscard(Effect.gen(function*() {
        const payloads = yield* (yield* Wakeups).subscribe("worker")
        const route = Effect.fnUntraced(function*(app: string) {
          if (yield* workers.wake(app)) return

          yield* wakeInstallation(app).pipe(
            Effect.catch((error) => Effect.logWarning("Could not write the application wake marker", error))
          )
        })

        yield* Queue.take(payloads).pipe(
          Effect.flatMap((payload) => route(payload.slice("worker:".length))),
          Effect.forever,
          Effect.forkScoped
        )
      }))

      const setupLink = Layer.effectDiscard(
        announceSetup(config.branding.origins.home).pipe(Effect.forkScoped)
      )

      return Layer.mergeAll(platform(config, webhook, workers), claims, setupLink, AccessRevocations.listen)
    })

    if (config.role === "api") return Layer.mergeAll(yield* serving, poolMetrics).pipe(Layer.provide(wakeups))

    const { execution } = yield* Effect.promise(() => import("./roles/Worker.ts"))
    const tasks = config.role === "worker"
      ? Layer.empty
      : (yield* Effect.promise(() => import("./roles/Scheduler.ts"))).scheduler(config, settings)

    const bot = config.role === "worker" ? Layer.empty : platformBot

    return Layer.mergeAll(bot, config.role === "all" ? yield* serving : Layer.empty, poolMetrics).pipe(
      Layer.provide(execution(config, config.role, storage, tasks, settings.workerPollMs)),
      Layer.provide(wakeups)
    )
  }))
