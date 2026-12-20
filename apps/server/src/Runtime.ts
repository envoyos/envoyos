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
import { type Polling, repeatPoll } from "@envoyos/database/Polling"
import { expireAttempts } from "@envoyos/database/Workloads"
import { observeApplications } from "@envoyos/events/Applications"
import { initializeSetup } from "@envoyos/identity/passkeys/Setup"
import { sweep } from "@envoyos/integrations/Executions"
import { probe } from "@envoyos/integrations/Health"
import * as Sync from "@envoyos/integrations/Sync"
import * as Outgoing from "@envoyos/integrations/webhooks/Outgoing"
import { platformBot, platformWebhook } from "@envoyos/notifications/Bot"
import * as Notifications from "@envoyos/notifications/Dispatcher"
import { collect as collectRecovery } from "@envoyos/recovery/Health"
import { admit } from "@envoyos/recovery/restore/Isolation"
import { pendingBatch } from "@envoyos/search/External"
import { expireShares } from "@envoyos/sharing/Retention"
import { moveBatch } from "@envoyos/storage/maintenance/Placement"
import { reportCause } from "@envoyos/telemetry/errors/Reporter"
import { collect } from "@envoyos/telemetry/operations/Gauges"
import type { PollOperation } from "@envoyos/telemetry/Telemetry"
import { engine, type Operations } from "@envoyos/workflows/Engine"
import { expireSteps } from "@envoyos/workflows/Retention"
import { installRepair } from "@envoyos/workflows/Schedules"
import { tick as toolFlowTick } from "@envoyos/workflows/ToolRunner"
import { Config, Duration, Effect, Layer, Metric } from "effect"
import { FetchHttpClient } from "effect/http"

import { executionSettings } from "./config/ExecutionSettings.ts"
import type { ServerConfig } from "./config/ServerConfig.ts"
import { tick as automations } from "./modules/events/Automations.ts"
import { pump } from "./modules/events/Dispatch.ts"
import { LiveUpdates } from "./modules/live/LiveUpdates.ts"
import { alertRecovery } from "./modules/recovery/Alerts.ts"
import { run as retention } from "./modules/retention/Retention.ts"
import { workerDispatch } from "./modules/workflows/Availability.ts"
import { idleTimeout, platform } from "./Platform.ts"
import { schedulerHints } from "./platform/Polling.ts"

const samplePool = Effect.gen(function*() {
  const client = yield* PgClient
  const stats = yield* client.poolStats

  yield* Metric.update(Metric.gauge("platform_pool_pending"), stats.pending)

  const [wait] = yield* Effect.scoped(Effect.timed(client.reserve)).pipe(Effect.timeout("2 seconds"))

  yield* Metric.update(Metric.gauge("platform_pool_checkout_ms"), Duration.toMillis(wait))
})

const poll = <A, E, R>(name: PollOperation, work: Effect.Effect<A, E, R>, delay: number, polling?: Polling) =>
  repeatPoll(
    work.pipe(
      Effect.withSpan(name),
      Effect.catchCause((cause) => reportCause(cause).pipe(Effect.andThen(Effect.logError(name + " failed"))))
    ),
    delay,
    polling
  ).pipe(Effect.forkScoped)

/**
 * Starts the configured API and execution roles after schema verification.
 *
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const runtime = <TickError, ExecuteError>(
  config: ServerConfig,
  operations: Operations<TickError, ExecuteError>
) =>
  Layer.unwrap(Effect.gen(function*() {
    yield* checkSchema(config.fixtures)

    yield* admit(config.role === "recovery")

    if (config.role === "recovery") return platform(config)
    if (config.role === "api" || config.role === "all") yield* initializeSetup

    const apps = config.apps.map((app) => app.id)
    const webhook = platformWebhook("https://api." + config.domain + config.suffix).pipe(
      Layer.provide(FetchHttpClient.layer)
    )

    const settings = yield* executionSettings

    // Leave time for request handling and reconnect before either the socket or SDK timeout.
    const workers = workerDispatch(Math.min(12000, Math.floor((yield* idleTimeout) * 0.8)))

    const hints = config.role === "worker"
      ? undefined
      : yield* schedulerHints(settings.idlePollMaxMs, settings.schedulerNotifications, workers)

    if (config.role === "api") return platform(config, webhook, workers)

    if (hints) {
      const delivery = yield* pendingBatch

      yield* installRepair()
      yield* observeApplications(apps)

      if (yield* Config.String("TELEMETRY_ENDPOINT").pipe(Config.withDefault(""))) {
        if (yield* Config.Boolean("BACKUP_ENABLED").pipe(Config.withDefault(false))) {
          yield* poll("Recovery.health", collectRecovery, 30000)
        }

        yield* poll("Telemetry.pool", samplePool, 30000)
        yield* poll("Telemetry.collect", collect(apps), 30000)
      }

      if (yield* Config.String("BACKUP_REPORTS").pipe(Config.withDefault(""))) {
        yield* poll("Recovery.reports", alertRecovery, 60000)
      }
      yield* poll("ToolFlows.tick", toolFlowTick(apps), 5000)
      yield* poll("Automations.tick", automations, settings.schedulerPollMs, hints.automations)
      if (yield* Config.String("STORAGE_DIRECTORY").pipe(Config.withDefault(""))) {
        yield* poll("Storage.move", moveBatch, 5000)
      }
      yield* poll("Retention.run", retention, 3600000)
      yield* poll("Sharing.expire", expireShares, 3600000)
      yield* poll("Workflows.expire", expireSteps, 3600000)
      yield* poll("Workloads.expire", expireAttempts, settings.maintenancePollMs)
      if (delivery) yield* poll("Search.publish", delivery, settings.deliveryPollMs)
      yield* poll("Memory.expire", purge, settings.maintenancePollMs)
      yield* poll(
        "Integrations.sync",
        Sync.tick(apps, settings.integrationConcurrency),
        settings.deliveryPollMs,
        hints.sync
      )
      yield* poll("Integrations.recover", sweep, settings.maintenancePollMs)
      yield* poll("Integrations.health", probe(apps, settings.integrationConcurrency), settings.maintenancePollMs)
      yield* poll(
        "Webhooks.poll",
        Outgoing.tick(apps, settings.webhookConcurrency),
        settings.deliveryPollMs,
        hints.webhooks
      )
      yield* poll(
        "Notifications.poll",
        Notifications.dispatch(settings.notificationConcurrency),
        settings.deliveryPollMs,
        hints.notifications
      )
      yield* Effect.forkScoped(pump(apps, yield* LiveUpdates, hints.events))
    }

    const execution = engine(
      config.role,
      operations,
      agents(config.role, apps, settings, hints?.agents),
      settings,
      hints?.workflows
    )

    const bot = config.role === "worker"
      ? Layer.empty
      : platformBot.pipe(Layer.provide(FetchHttpClient.layer))

    return Layer.merge(bot, config.role === "all" ? platform(config, webhook, workers) : Layer.empty).pipe(
      Layer.provide(execution)
    )
  }))
