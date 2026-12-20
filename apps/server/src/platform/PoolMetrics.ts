/**
 * Pool occupancy gauges read from the pool's own counters.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { PgClient } from "@effect/sql-pg/PgClient"
import { Effect, Layer, Metric, Schedule } from "effect"

/**
 * Updates `platform_pool_used`, `platform_pool_idle` and `platform_pool_pending` every 15 seconds. It runs no statement
 * and never checks out a connection, so idle connections still reach the pool's idle timeout.
 *
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const poolMetrics = Layer.effectDiscard(Effect.gen(function*() {
  const client = yield* PgClient

  yield* Effect.gen(function*() {
    const stats = yield* client.poolStats

    yield* Metric.update(Metric.gauge("platform_pool_used"), stats.used)
    yield* Metric.update(Metric.gauge("platform_pool_idle"), stats.idle)
    yield* Metric.update(Metric.gauge("platform_pool_pending"), stats.pending)
  }).pipe(Effect.repeat(Schedule.spaced("15 seconds")), Effect.forkScoped)
}))
