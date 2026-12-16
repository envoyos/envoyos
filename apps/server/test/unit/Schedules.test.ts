import { assert, it } from "@effect/vitest"
import { repeatPoll } from "@envoyos/database/Polling"
import { searchBatchSize } from "@envoyos/search/External"
import { enginePoolConfig } from "@envoyos/workflows/engine/Cluster"
import { due, preview, type Rule } from "@envoyos/workflows/scheduling/Recurrence"
import { Clock, ConfigProvider, Duration, Effect, Queue } from "effect"
import { TestClock } from "effect/testing"

import { executionSettings } from "../../src/config/ExecutionSettings.ts"

it.effect("limits polling, provider fan-out and engine pool waits before work starts", () =>
  Effect.gen(function*() {
    const settings = ConfigProvider.fromUnknown({
      ENGINE_ACQUIRE_TIMEOUT: "250 millis",
      SCHEDULER_POLL_MS: "500",
      WEBHOOK_CONCURRENCY: "1",
      SEARCH_BATCH_SIZE: "25"
    })

    const execution = yield* executionSettings.parse(settings)
    const pool = yield* enginePoolConfig.parse(settings)

    assert.strictEqual(execution.schedulerPollMs, 500)
    assert.strictEqual(execution.workerPollMs, 1000)
    assert.strictEqual(execution.webhookConcurrency, 1)
    assert.strictEqual(yield* searchBatchSize.parse(settings), 25)
    assert.strictEqual(Duration.toMillis(pool.acquireTimeout), 250)
    assert.strictEqual(Duration.toMillis(pool.idleTimeout), 60000)
    assert.strictEqual(Duration.toMillis(pool.statementTimeout), 15000)
    assert.strictEqual(pool.maxConnections, 5)

    const limited = yield* executionSettings.parse(ConfigProvider.fromUnknown({
      DATABASE_POOL_MAX: "4",
      WEBHOOK_CONCURRENCY: "16"
    }))
    assert.strictEqual(limited.webhookConcurrency, 1)
    assert.strictEqual(limited.notificationConcurrency, 1)
    assert.strictEqual(limited.integrationConcurrency, 1)
    assert.strictEqual(limited.agentDispatchBatchSize, 1)
    const polling = yield* executionSettings.parse(ConfigProvider.fromUnknown({
      DATABASE_POOL_MAX: "4",
      SCHEDULER_NOTIFICATIONS: "false"
    }))
    assert.strictEqual(polling.webhookConcurrency, 2)

    for (const invalid of [
      { IDLE_POLL_MAX_MS: "0" },
      { SCHEDULER_POLL_MS: "0" },
      { WORKER_POLL_MS: "5001" },
      { DELIVERY_POLL_MS: "1000.5" },
      { MAINTENANCE_POLL_MS: "1" },
      { AGENT_DISPATCH_BATCH_SIZE: "17" },
      { INTEGRATION_CONCURRENCY: "-1" },
      { NOTIFICATION_CONCURRENCY: "unlimited" },
      { WEBHOOK_CONCURRENCY: "0" }
    ]) {
      const error = yield* Effect.flip(executionSettings.parse(ConfigProvider.fromUnknown(invalid)))

      assert.strictEqual(error._tag, "ConfigError")
    }

    const invalid = ConfigProvider.fromUnknown({ SEARCH_BATCH_SIZE: "201", ENGINE_IDLE_TIMEOUT: "0 seconds" })

    assert.strictEqual((yield* Effect.flip(searchBatchSize.parse(invalid)))._tag, "ConfigError")
    assert.strictEqual((yield* Effect.flip(enginePoolConfig.parse(invalid)))._tag, "ConfigError")
  }))

it.effect("skips a nonexistent time and fires only the first repeated wall time", () =>
  Effect.gen(function*() {
    const cron = (expression: string): Rule => ({ kind: "cron", expression, timezone: "America/New_York" })

    yield* TestClock.setTime(Date.parse("2026-03-07T08:00Z"))
    const spring = yield* preview(cron("30 2 * * *"), yield* Clock.currentTimeMillis)
    assert.strictEqual(spring[0], Date.parse("2026-03-09T06:30Z"))

    yield* TestClock.setTime(Date.parse("2026-10-31T06:00Z"))
    const autumn = yield* preview(cron("30 1 * * *"), yield* Clock.currentTimeMillis)
    assert.deepStrictEqual(autumn.slice(0, 2), [Date.parse("2026-11-01T05:30Z"), Date.parse("2026-11-02T06:30Z")])

    const repeated = yield* due(
      { rule: cron("30 1 * * *"), misfire: "catch_up_once", catchUpLimit: 1 },
      Date.parse("2026-10-31T05:30Z"),
      Date.parse("2026-11-01T06:10Z")
    )
    assert.deepStrictEqual(repeated, { times: [autumn[0]], nextAt: autumn[1] })

    const impossible = yield* Effect.flip(preview(cron("0 0 31 2 *"), yield* Clock.currentTimeMillis))
    assert.strictEqual(impossible.reason, "Invalid")
  }))

it.effect("bounds catch-up without shifting the interval or repeating a delayed run", () =>
  Effect.gen(function*() {
    const interval = { rule: { kind: "interval", everyMs: 60000 }, catchUpLimit: 2 } as const
    const times = (misfire: "skip" | "catch_up_once" | "catch_up_all") => due({ ...interval, misfire }, 1000, 210000)
    assert.deepStrictEqual(yield* times("skip"), { times: [], nextAt: 241000 })
    assert.deepStrictEqual(yield* times("catch_up_once"), { times: [181000], nextAt: 241000 })
    assert.deepStrictEqual(yield* times("catch_up_all"), { times: [1000, 61000], nextAt: 241000 })

    const first = Date.parse("2024-02-23T09:00:00Z")
    const now = Date.parse("2024-03-01T09:00:00Z")
    const daily = {
      rule: { kind: "cron", expression: "0 9 * * *", timezone: "UTC" },
      misfire: "catch_up_once",
      catchUpLimit: 1
    } as const
    assert.deepStrictEqual((yield* due(daily, first, now - 1)).times, [Date.parse("2024-02-29T09:00:00Z")])
    const recovered = yield* due(daily, first, now)
    assert.deepStrictEqual(recovered.times, [now])
    assert.deepStrictEqual(yield* due(daily, recovered.nextAt!, first), { times: [], nextAt: recovered.nextAt })

    const delayed = { rule: { kind: "once", at: 5000 }, misfire: "catch_up_once", catchUpLimit: 1 } as const
    assert.deepStrictEqual(yield* due(delayed, 5000, 8000), { times: [5000], nextAt: null })
  }))

it.effect("backs off empty passes, wakes on new work and returns to normal pacing", () =>
  Effect.gen(function*() {
    const wake = yield* Queue.dropping<void>(1)
    const passes: Array<number> = []

    yield* TestClock.setTime(0)
    yield* repeatPoll(
      Effect.gen(function*() {
        passes.push(yield* Clock.currentTimeMillis)
        return passes.length === 5
      }),
      100,
      { maximum: 250, wake }
    ).pipe(Effect.forkScoped)

    yield* TestClock.adjust(600)
    assert.deepStrictEqual(passes, [0, 100, 300, 550])

    yield* Queue.offer(wake, undefined)
    yield* TestClock.adjust(100)
    assert.deepStrictEqual(passes, [0, 100, 300, 550, 600, 700])
  }))
