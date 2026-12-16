/**
 * Startup limits for scheduler passes and worker polling.
 *
 * @stability unstable
 * @since 0.1.0
 */
import { corePoolLimit } from "@envoyos/database/DatabaseConfig"
import { Config, Schema } from "effect"

const bounded = (name: string, minimum: number, maximum: number, fallback: number) =>
  Config.schema(Schema.Int.check(Schema.isBetween({ minimum, maximum })), name).pipe(Config.withDefault(fallback))

/** @internal */
export const executionSettings = Config.all({
  poolMax: corePoolLimit,
  idlePollMaxMs: bounded("IDLE_POLL_MAX_MS", 500, 60000, 5000),
  schedulerNotifications: Config.Boolean("SCHEDULER_NOTIFICATIONS").pipe(Config.withDefault(true)),
  schedulerPollMs: bounded("SCHEDULER_POLL_MS", 250, 10000, 1000),
  workerPollMs: bounded("WORKER_POLL_MS", 100, 5000, 1000),
  deliveryPollMs: bounded("DELIVERY_POLL_MS", 250, 60000, 2000),
  maintenancePollMs: bounded("MAINTENANCE_POLL_MS", 10000, 300000, 60000),
  agentDispatchBatchSize: bounded("AGENT_DISPATCH_BATCH_SIZE", 1, 16, 2),
  integrationConcurrency: bounded("INTEGRATION_CONCURRENCY", 1, 8, 2),
  webhookConcurrency: bounded("WEBHOOK_CONCURRENCY", 1, 16, 2),
  notificationConcurrency: bounded("NOTIFICATION_CONCURRENCY", 1, 16, 2)
}).pipe(Config.map(({ poolMax, ...settings }) => {
  // LISTEN pins a connection. Limit each fan-out to half of the remaining pool.
  const usable = poolMax - (settings.schedulerNotifications && poolMax > 1 ? 1 : 0)
  const capacity = Math.max(1, Math.floor(usable / 2))

  return {
    ...settings,
    agentDispatchBatchSize: Math.min(settings.agentDispatchBatchSize, capacity),
    integrationConcurrency: Math.min(settings.integrationConcurrency, capacity),
    webhookConcurrency: Math.min(settings.webhookConcurrency, capacity),
    notificationConcurrency: Math.min(settings.notificationConcurrency, capacity)
  }
}))
