/**
 * Tests execution settings and the scheduler's wall-time, catch-up, wake and back-off rules.
 */
import { assert, it } from "@effect/vitest"
import * as Scheduler from "@envoyos/database/Scheduler"
import { Wakeups } from "@envoyos/database/Wakeups"
import { SearchConfig } from "@envoyos/search/SearchConfig"
import { enginePoolConfig } from "@envoyos/workflows/engine/EngineConfig"
import { due, preview, type Rule } from "@envoyos/workflows/scheduling/Recurrence"
import { openAt, opensAt } from "@envoyos/workflows/WorkerPolicies"
import { Clock, ConfigProvider, Deferred, Duration, Effect, Fiber, Layer, Logger, Queue, type Scope } from "effect"
import { TestClock } from "effect/testing"

import { executionSettings } from "../../src/config/ExecutionSettings.ts"
import { TestFailure } from "../fixtures/TestFailure.ts"

const searchConfig = (settings: ConfigProvider.ConfigProvider) =>
  Layer.fresh(SearchConfig.layer).pipe(Layer.provide(ConfigProvider.layer(settings)))

it.effect("limits polling, provider fan-out and engine pool waits before work starts", () =>
  Effect.gen(function*() {
    const settings = ConfigProvider.fromUnknown({
      ENGINE_ACQUIRE_TIMEOUT: "250 millis",
      SCHEDULER_IDLE_MAX_MS: "60000",
      WEBHOOK_CONCURRENCY: "1",
      SEARCH_BATCH_SIZE: "25"
    })

    const execution = yield* executionSettings.parse(settings)
    const pool = yield* enginePoolConfig.parse(settings)

    assert.strictEqual(execution.schedulerIdleMaxMs, 60000)
    assert.strictEqual(execution.schedulerFallbackMs, 5000)
    assert.strictEqual(execution.workerPollMs, 5000)
    assert.strictEqual(execution.workerClaimHoldMs, 240000)
    assert.strictEqual(execution.webhookConcurrency, 1)
    assert.strictEqual((yield* SearchConfig.pipe(Effect.provide(searchConfig(settings)))).batchSize, 25)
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
    assert.strictEqual(limited.schedulerConcurrency, 1)
    const polling = yield* executionSettings.parse(ConfigProvider.fromUnknown({
      DATABASE_POOL_MAX: "4",
      SCHEDULER_NOTIFICATIONS: "false"
    }))
    assert.strictEqual(polling.webhookConcurrency, 2)

    const invalid = ConfigProvider.fromUnknown({ SEARCH_BATCH_SIZE: "201", ENGINE_IDLE_TIMEOUT: "0 seconds" })

    assert.strictEqual(
      (yield* Effect.flip(SearchConfig.pipe(Effect.provide(searchConfig(invalid)))))._tag,
      "ConfigError"
    )
    assert.strictEqual((yield* Effect.flip(enginePoolConfig.parse(invalid)))._tag, "ConfigError")
  }))

it.effect.each([
  { SCHEDULER_IDLE_MAX_MS: "4999" },
  { SCHEDULER_FALLBACK_MS: "60001" },
  { SCHEDULER_FALLBACK_MS: "1000.5" },
  { WORKER_POLL_MS: "5001" },
  { WORKER_CLAIM_HOLD_MS: "29999" },
  { WORKER_CLAIM_HOLD_MS: "600001" },
  { AGENT_DISPATCH_BATCH_SIZE: "17" },
  { INTEGRATION_CONCURRENCY: "-1" },
  { NOTIFICATION_CONCURRENCY: "unlimited" },
  { WEBHOOK_CONCURRENCY: "0" }
])("refuses an execution setting out of bounds: %o", (invalid) =>
  Effect.gen(function*() {
    const error = yield* Effect.flip(executionSettings.parse(ConfigProvider.fromUnknown(invalid)))

    assert.strictEqual(error._tag, "ConfigError")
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

const settings = { ceiling: Duration.seconds(300), fallback: Duration.seconds(5), concurrency: 4 }

// Runs `effect` on a fiber the test clock wakes. The clock waits until every fiber that fiber resumes has suspended,
// so forked passes and wake forwarders finish before the test reads `runs`. The step back keeps the clock unchanged.
const settled = Effect.fnUntraced(function*<A>(effect: Effect.Effect<A, never, Scope.Scope>) {
  yield* TestClock.setTime((yield* Clock.currentTimeMillis) - 1)

  const fiber = yield* Effect.forkChild(Effect.andThen(Effect.sleep("1 millis"), effect))

  yield* TestClock.adjust("1 millis")
  yield* Fiber.join(fiber)
})

// Records when each task starts, and stands in for LISTEN with queues the test controls.
const harness = Effect.gen(function*() {
  const subscribers: Array<{ readonly key: string; readonly queue: Queue.Queue<string> }> = []
  const reconnects = yield* Queue.unbounded<void>()
  const runs = new Map<string, Array<number>>()
  let listening = true

  const wakeups = Layer.succeed(
    Wakeups,
    Wakeups.of({
      subscribe: (key) =>
        Effect.map(Queue.unbounded<string>(), (queue) => {
          subscribers.push({ key, queue })
          return queue
        }),
      await: () => Effect.succeed(false),
      connected: Effect.succeed(reconnects),
      listening: Effect.sync(() => listening)
    })
  )

  const record = (name: string) =>
    Effect.flatMap(Clock.currentTimeMillis, (now) =>
      Effect.sync(() => {
        runs.set(name, [...runs.get(name) ?? [], now])
        return runs.get(name)!.length
      }))

  const start = (tasks: ReadonlyArray<Scheduler.Task<never>>) =>
    settled(Scheduler.run(tasks, settings).pipe(Effect.provide([wakeups, Logger.layer([])]), Effect.forkScoped))

  const notify = (payload: string) =>
    settled(Effect.forEach(
      subscribers.filter(({ key }) => payload === key || payload.startsWith(key + ":")),
      ({ queue }) => Queue.offer(queue, payload),
      { discard: true }
    ))

  return {
    runs: (name: string) => runs.get(name) ?? [],
    record,
    start,
    notify,
    reconnect: settled(Queue.offer(reconnects, undefined)),
    disconnect: Effect.sync(() => {
      listening = false
    })
  }
})

const idle: Scheduler.Outcome = Scheduler.Outcome.Idle({ next: undefined })

it.effect("sleeps until the earliest next and runs cadence tasks on their period", () =>
  Effect.gen(function*() {
    const { runs, record, start } = yield* harness

    yield* TestClock.setTime(0)
    yield* start([
      {
        name: "A",
        run: Effect.map(record("A"), (count) => Scheduler.Outcome.Idle({ next: count === 1 ? 30000 : undefined }))
      },
      { name: "B", run: Effect.as(record("B"), idle) },
      { name: "C", run: Effect.as(record("C"), Scheduler.Outcome.Worked()), every: "60 seconds" }
    ])
    yield* TestClock.adjust("300 seconds")

    assert.deepStrictEqual(runs("A"), [0, 30000])
    assert.deepStrictEqual(runs("B"), [0, 300000])
    assert.deepStrictEqual(runs("C"), [0, 60000, 120000, 180000, 240000, 300000])
  }))

it.effect("a wake runs only matching tasks", () =>
  Effect.gen(function*() {
    const { runs, record, start, notify } = yield* harness

    yield* TestClock.setTime(0)
    yield* start([
      { name: "search", run: Effect.as(record("search"), idle), wake: ["events:search"] },
      { name: "live", run: Effect.as(record("live"), idle), wake: ["events:live"] }
    ])
    yield* TestClock.adjust("1 second")
    yield* notify("events:search")

    assert.deepStrictEqual(runs("search"), [0, 1000])
    assert.deepStrictEqual(runs("live"), [0])
  }))

it.effect("a wake during a pass reruns the task and never runs it twice at once", () =>
  Effect.gen(function*() {
    const { runs, record, start, notify } = yield* harness
    const release = yield* Deferred.make<void>()
    let active = 0
    let most = 0

    yield* TestClock.setTime(0)
    yield* start([{
      name: "A",
      wake: ["workflows"],
      run: Effect.gen(function*() {
        active++
        most = Math.max(most, active)

        if ((yield* record("A")) === 1) yield* Deferred.await(release)

        active--
        return idle
      })
    }])
    yield* notify("workflows")
    yield* notify("workflows")
    yield* TestClock.adjust("1 second")

    assert.deepStrictEqual(runs("A"), [0])

    yield* settled(Deferred.succeed(release, undefined))

    assert.deepStrictEqual(runs("A"), [0, 1000])
    assert.strictEqual(most, 1)
  }))

it.effect("a failing task backs off, resets after a success and does not delay others", () =>
  Effect.gen(function*() {
    const { runs, record, start } = yield* harness
    const gaps = (name: string) => runs(name).slice(1).map((at, index) => at - runs(name)[index])

    yield* TestClock.setTime(0)
    yield* start([
      { name: "A", run: Effect.andThen(record("A"), Effect.fail(new TestFailure({ reason: "unavailable" }))) },
      { name: "B", run: Effect.map(record("B"), (count) => count < 3 ? Scheduler.Outcome.Worked() : idle) },
      {
        name: "C",
        run: Effect.flatMap(
          record("C"),
          (count): Effect.Effect<Scheduler.Outcome> =>
            count === 2
              ? Effect.succeed(Scheduler.Outcome.Worked())
              : count < 4
              ? Effect.die("defect")
              : Effect.succeed(idle)
        )
      }
    ])
    yield* TestClock.adjust("8 seconds")

    assert.deepStrictEqual(runs("B"), [0, 0, 0])

    const [first, second, third] = gaps("A")
    assert.isTrue(first >= 800 && first <= 1200, String(first))
    assert.isTrue(second >= 1600 && second <= 2400, String(second))
    assert.isTrue(third >= 3200 && third <= 4800, String(third))

    const [failed, worked, again] = gaps("C")
    assert.isTrue(failed >= 800 && failed <= 1200, String(failed))
    assert.strictEqual(worked, 0)
    assert.isTrue(again >= 800 && again <= 1200, String(again))
  }))

it.effect("a reconnect makes every task due", () =>
  Effect.gen(function*() {
    const { runs, record, start, reconnect } = yield* harness

    yield* TestClock.setTime(0)
    yield* start([
      { name: "A", run: Effect.as(record("A"), idle) },
      { name: "B", run: Effect.as(record("B"), Scheduler.Outcome.Idle({ next: 60000 })) }
    ])
    yield* TestClock.adjust("2 seconds")
    yield* reconnect

    assert.deepStrictEqual(runs("A"), [0, 2000])
    assert.deepStrictEqual(runs("B"), [0, 2000])
  }))

it.effect("uses the fallback ceiling while disconnected", () =>
  Effect.gen(function*() {
    const { runs, record, start, disconnect } = yield* harness

    yield* TestClock.setTime(0)
    yield* disconnect
    yield* start([{ name: "A", run: Effect.as(record("A"), idle) }])
    yield* TestClock.adjust("12 seconds")

    assert.deepStrictEqual(runs("A"), [0, 5000, 10000])
  }))

const kolkata = { startMinute: 540, endMinute: 1020, timezone: "Asia/Kolkata" }
const overnight = { startMinute: 1320, endMinute: 360, timezone: "America/New_York" }

it.each([
  { limits: kolkata, at: Date.UTC(2026, 11, 21, 4), open: true },
  { limits: kolkata, at: Date.UTC(2026, 11, 21, 12), open: false },
  { limits: kolkata, at: Date.UTC(2026, 11, 21, 3, 29), open: false },
  { limits: overnight, at: Date.UTC(2026, 11, 21, 4), open: true },
  { limits: overnight, at: Date.UTC(2026, 11, 21, 12), open: false }
])("opens the window in the policy's zone: $limits.timezone at $at", ({ limits, at, open }) => {
  assert.strictEqual(openAt(limits, at), open)
})

it.each([
  { limits: kolkata, at: Date.UTC(2026, 11, 21, 4), opens: Date.UTC(2026, 11, 21, 4) },
  { limits: kolkata, at: Date.UTC(2026, 11, 21, 3, 29, 30), opens: Date.UTC(2026, 11, 21, 3, 30) },
  { limits: kolkata, at: Date.UTC(2026, 11, 21, 12), opens: Date.UTC(2026, 11, 22, 3, 30) },
  { limits: overnight, at: Date.UTC(2026, 11, 21, 12), opens: Date.UTC(2026, 11, 22, 3) }
])("finds the next window opening in the policy's zone: $limits.timezone at $at", ({ limits, at, opens }) => {
  assert.strictEqual(opensAt(limits, at), opens)
})
