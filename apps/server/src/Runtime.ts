/**
 * Server role selection after database compatibility checks.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { PgClient } from "@effect/sql-pg/PgClient"
import { purge } from "@envoyos/agents/library/Memory"
import { agents } from "@envoyos/agents/Runner"
import { checkSchema } from "@envoyos/database/migrations/Runner"
import { expireAttempts } from "@envoyos/database/Workloads"
import { observeApplications } from "@envoyos/events/Applications"
import { sweep } from "@envoyos/integrations/Executions"
import { probe } from "@envoyos/integrations/Health"
import * as Sync from "@envoyos/integrations/Sync"
import * as Outgoing from "@envoyos/integrations/webhooks/Outgoing"
import { platformBot, platformWebhook } from "@envoyos/notifications/Bot"
import * as Notifications from "@envoyos/notifications/Dispatcher"
import { collect as collectRecovery } from "@envoyos/recovery/Health"
import { admit } from "@envoyos/recovery/restore/Isolation"
import { pendingBatch } from "@envoyos/search/External"
import { reportCause } from "@envoyos/telemetry/errors/Reporter"
import { collect } from "@envoyos/telemetry/operations/Gauges"
import { engine, type Operations } from "@envoyos/workflows/Engine"
import { installRepair } from "@envoyos/workflows/Schedules"
import { Config, Duration, Effect, Layer, Metric } from "effect"
import { FetchHttpClient } from "effect/http"

import { executionSettings } from "./config/ExecutionSettings.ts"
import type { ServerConfig } from "./config/ServerConfig.ts"
import { tick as automations } from "./modules/events/Automations.ts"
import { pump } from "./modules/events/Dispatch.ts"
import { LiveUpdates } from "./modules/live/LiveUpdates.ts"
import { platform } from "./Platform.ts"

const samplePool = Effect.gen(function*() {
  const client = yield* PgClient
  const stats = yield* client.poolStats

  yield* Metric.update(Metric.gauge("platform_pool_pending"), stats.pending)

  const [wait] = yield* Effect.scoped(Effect.timed(client.reserve)).pipe(Effect.timeout("2 seconds"))

  yield* Metric.update(Metric.gauge("platform_pool_checkout_ms"), Duration.toMillis(wait))
})

const poll = <A, E, R>(name: string, work: Effect.Effect<A, E, R>, delay: Duration.Input) =>
  work.pipe(
    Effect.withSpan(name),
    Effect.catchCause((cause) => reportCause(cause).pipe(Effect.andThen(Effect.logError(name + " failed")))),
    Effect.andThen(Effect.sleep(delay)),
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

    yield* admit(config.role === "recovery")

    if (config.role === "recovery") return platform(config)

    const apps = config.apps.map((app) => app.id)
    const webhook = platformWebhook("https://api." + config.domain + config.suffix).pipe(
      Layer.provide(FetchHttpClient.layer)
    )
    if (config.role === "api") return platform(config, webhook)

    const settings = yield* executionSettings

    if (config.role !== "worker") {
      const delivery = yield* pendingBatch

      yield* installRepair()
      yield* observeApplications(apps)

      if (yield* Config.String("TELEMETRY_ENDPOINT").pipe(Config.withDefault(""))) {
        if (yield* Config.Boolean("BACKUP_ENABLED").pipe(Config.withDefault(false))) {
          yield* poll("Recovery.health", collectRecovery, "30 seconds")
        }

        yield* poll("Telemetry.pool", samplePool, "30 seconds")
        yield* poll("Telemetry.collect", collect(apps), "30 seconds")
      }

      yield* poll("Automations.tick", automations, settings.schedulerPollMs)
      yield* poll("Workloads.expire", expireAttempts, settings.maintenancePollMs)
      if (delivery) yield* poll("Search.publish", delivery, settings.deliveryPollMs)
      yield* poll("Memory.expire", purge, settings.maintenancePollMs)
      yield* poll("Integrations.sync", Sync.tick(apps, settings.integrationConcurrency), settings.deliveryPollMs)
      yield* poll("Integrations.recover", sweep, settings.maintenancePollMs)
      yield* poll("Integrations.health", probe(apps, settings.integrationConcurrency), settings.maintenancePollMs)
      yield* poll("Webhooks.deliver", Outgoing.tick(apps, settings.webhookConcurrency), settings.deliveryPollMs)
      yield* poll(
        "Notifications.deliver",
        Notifications.dispatch(settings.notificationConcurrency),
        settings.deliveryPollMs
      )
      yield* Effect.forkScoped(pump(apps, yield* LiveUpdates))
    }

    const execution = engine(config.role, operations, agents(config.role, apps, settings), settings)

    const bot = config.role === "worker"
      ? Layer.empty
      : platformBot.pipe(Layer.provide(FetchHttpClient.layer))

    return Layer.merge(bot, config.role === "all" ? platform(config, webhook) : Layer.empty).pipe(
      Layer.provide(execution)
    )
  }))
