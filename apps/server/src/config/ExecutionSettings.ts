/**
 * Startup limits for the scheduler and worker polling.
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
  schedulerIdleMaxMs: bounded("SCHEDULER_IDLE_MAX_MS", 5000, 3600000, 300000),
  schedulerFallbackMs: bounded("SCHEDULER_FALLBACK_MS", 500, 60000, 5000),
  schedulerNotifications: Config.Boolean("SCHEDULER_NOTIFICATIONS").pipe(Config.withDefault(true)),
  workerPollMs: bounded("WORKER_POLL_MS", 100, 5000, 1000),
  workerClaimHoldMs: bounded("WORKER_CLAIM_HOLD_MS", 30000, 600000, 240000),
  agentDispatchBatchSize: bounded("AGENT_DISPATCH_BATCH_SIZE", 1, 16, 2),
  integrationConcurrency: bounded("INTEGRATION_CONCURRENCY", 1, 8, 2),
  webhookConcurrency: bounded("WEBHOOK_CONCURRENCY", 1, 16, 2),
  notificationConcurrency: bounded("NOTIFICATION_CONCURRENCY", 1, 16, 2)
}).pipe(Config.map(({ poolMax, ...settings }) => {
  // LISTEN pins a connection. Limit the scheduler and each fan-out to half of the remaining pool.
  const usable = poolMax - (settings.schedulerNotifications && poolMax > 1 ? 1 : 0)
  const capacity = Math.max(1, Math.floor(usable / 2))

  return {
    ...settings,
    schedulerConcurrency: capacity,
    agentDispatchBatchSize: Math.min(settings.agentDispatchBatchSize, capacity),
    integrationConcurrency: Math.min(settings.integrationConcurrency, capacity),
    webhookConcurrency: Math.min(settings.webhookConcurrency, capacity),
    notificationConcurrency: Math.min(settings.notificationConcurrency, capacity)
  }
}))
