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
import * as Notifications from "@envoyos/notifications/Dispatcher"
import { collect as collectRecovery } from "@envoyos/recovery/Health"
import { admit } from "@envoyos/recovery/restore/Isolation"
import { pendingBatch } from "@envoyos/search/External"
import { reportCause } from "@envoyos/telemetry/errors/Reporter"
import { collect } from "@envoyos/telemetry/operations/Gauges"
import { engine, type Operations } from "@envoyos/workflows/Engine"
import { cluster, runnerAddress } from "@envoyos/workflows/engine/Cluster"
import { installRepair } from "@envoyos/workflows/Schedules"
import { Config, Duration, Effect, Layer, Metric } from "effect"

import { platformBot, platformWebhook } from "@envoyos/notifications/Bot"
import { FetchHttpClient } from "effect/http"
import type { ServerConfig } from "./config/ServerConfig.ts"
import { enabledModules, extensions } from "./modules/Applications.ts"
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

const poll = <A, E, R>(name: string, work: Effect.Effect<A, E, R>, seconds = 2) =>
  work.pipe(
    Effect.withSpan(name),
    Effect.catchCause((cause) => reportCause(cause).pipe(Effect.andThen(Effect.logError(name + " failed")))),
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

    yield* admit(config.role === "recovery")

    if (config.role === "recovery") return platform(config)

    const apps = config.apps.map((app) => app.id)
    const modules = enabledModules(apps).map((entry) => entry.runtime(config))
    const telegram = extensions(apps).some((entry) => entry.telegram)
    const webhook = telegram ? Layer.empty : platformWebhook("https://api." + config.domain + config.suffix).pipe(
      Layer.provide(FetchHttpClient.layer)
    )
    const api = () =>
      platform(config, Layer.mergeAll(webhook, ...modules.map((entry) => entry.routes))).pipe(
        Layer.provide(Layer.mergeAll(Layer.empty, ...modules.map((entry) => entry.mcpServices)))
      )
    if (config.role === "api") {
      return modules.length ? api().pipe(Layer.provide(cluster(yield* runnerAddress, []))) : platform(config, webhook)
    }

    if (config.role !== "worker") {
      yield* installRepair()
      yield* observeApplications(apps)

      if (yield* Config.String("TELEMETRY_ENDPOINT").pipe(Config.withDefault(""))) {
        if (yield* Config.Boolean("BACKUP_ENABLED").pipe(Config.withDefault(false))) {
          yield* poll("Recovery.health", collectRecovery, 30)
        }

        yield* poll("Telemetry.pool", samplePool, 30)
        yield* poll("Telemetry.collect", collect(apps), 30)
      }

      yield* poll("Automations.tick", automations, 1)
      yield* poll("Workloads.expire", expireAttempts, 60)
      const delivery = yield* pendingBatch
      if (delivery) yield* poll("Search.publish", delivery)
      yield* poll("Memory.expire", purge, 60)
      yield* poll("Integrations.sync", Sync.tick(apps))
      yield* poll("Integrations.recover", sweep, 60)
      yield* poll("Integrations.health", probe(apps), 60)
      yield* poll("Webhooks.deliver", Outgoing.tick(apps))
      yield* poll("Notifications.deliver", Notifications.tick)
      yield* Effect.forkScoped(pump(apps, yield* LiveUpdates))
    }

    const execution = engine(config.role, operations, agents(config.role, apps))

    const bot = config.role === "worker" || telegram
      ? Layer.empty
      : platformBot.pipe(Layer.provide(FetchHttpClient.layer))

    return Layer.mergeAll(
      bot,
      config.role === "all" ? api() : Layer.empty,
      ...config.role === "scheduler" ? [] : modules.map((entry) => entry.worker),
      ...config.role === "worker" ? [] : modules.map((entry) => entry.scheduler)
    ).pipe(Layer.provide(execution))
  }))
