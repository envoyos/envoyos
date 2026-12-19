import { NodeServices } from "@effect/platform-node"
import { assert, layer } from "@effect/vitest"
import * as Budgets from "@envoyos/ai/Budgets"
import { requests } from "@envoyos/ai/Schema"
import { Database } from "@envoyos/database/Database"
import { dispatch } from "@envoyos/events/Dispatch"
import { publish } from "@envoyos/events/Outbox"
import { ErrorReporter } from "@envoyos/telemetry/errors/Reporter"
import * as Registry from "@envoyos/telemetry/incidents/Registry"
import { collect } from "@envoyos/telemetry/operations/Gauges"
import { read } from "@envoyos/telemetry/operations/Summaries"
import { expectFailure } from "@envoyos/testing/Failures"
import { ConfigProvider, Effect, Layer, Metric } from "effect"
import { TestClock } from "effect/testing"
import { randomUUID } from "node:crypto"

import { consumers } from "../../src/modules/events/Dispatch.ts"
import { Postgres } from "../setup/Postgres.ts"

const apps = ["alpha"]

layer(Postgres.layer, { timeout: "90 seconds" })("Operator telemetry", (it) => {
  it.effect("rejects unauthorized alerts and preserves resolution through concurrent delivery and late retries", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      const token = randomUUID()
      const actor = { owner: randomUUID(), apps, fresh: true, trace: randomUUID() }
      const started = Date.UTC(2026, 11, 12)
      const firing = {
        fingerprint: "outage",
        status: "firing",
        startsAt: new Date(started).toISOString(),
        labels: { alertname: "Queue stalled", app: "alpha", severity: "high" }
      } as const
      const deliver = Registry.receive("Bearer " + token, { alerts: [firing] })

      yield* TestClock.setTime(started)

      yield* Effect.gen(function*() {
        yield* Registry.receive("Bearer invalid", { alerts: [firing] }).pipe(expectFailure({ _tag: "Unauthorized" }))
        assert.isEmpty(yield* Registry.list())

        yield* Effect.all([deliver, deliver], { concurrency: 2 })

        const history = yield* Registry.list()

        assert.lengthOf(history, 1)

        const { id } = history[0]

        yield* Registry.change({ ...actor, fresh: false }, id, { kind: "resolve" }).pipe(
          expectFailure({ _tag: "Unauthorized" })
        )

        yield* Registry.change(actor, id, { kind: "note", body: "Checking worker" })
        yield* Registry.change(actor, id, { kind: "acknowledge" })
        yield* Registry.change(actor, id, { kind: "silence", minutes: 1 })

        assert.isEmpty(yield* Registry.list(true))

        yield* TestClock.adjust("1 minute")

        assert.lengthOf(yield* Registry.list(true), 1)

        yield* Registry.receive("Bearer " + token, {
          alerts: [
            { ...firing, endsAt: new Date(started + 60000).toISOString(), status: "resolved" }
          ]
        })
        yield* deliver

        const { incident, notes } = yield* Registry.inspect(id)

        assert.isEmpty(yield* Registry.list(true))
        assert.strictEqual(incident.acknowledged, started)
        assert.strictEqual(incident.resolved, started + 60000)
        assert.strictEqual(notes[0].body, "Checking worker")
        yield* Registry.change(actor, id, { kind: "silence", minutes: 1 }).pipe(
          expectFailure({ _tag: "IntegrationError", reason: "Conflict" })
        )
      }).pipe(
        Effect.provide([runtime, ConfigProvider.layer(ConfigProvider.fromUnknown({ ALERT_TOKEN: token }))])
      )
    }))

  it.effect("counts only matching roles and models toward the AI budget percentage", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      const actor = { owner: randomUUID(), apps, fresh: true, trace: randomUUID() }
      const started = Date.UTC(2026, 11, 12)

      yield* TestClock.setTime(started)

      yield* Effect.gen(function*() {
        const db = yield* Database
        const request = {
          owner: actor.owner,
          trace: actor.trace,
          app: "alpha",
          environment: "production",
          role: "draft",
          model: "small",
          provider: "ollama",
          profile: "local",
          revision: 1,
          mode: "text",
          attempt: 0,
          estimated: 100,
          reserved: 30,
          state: "running",
          started
        } as const

        yield* Budgets.configure(actor, { period: "day", limit: 100, role: "draft", model: "small" })
        yield* db.insert(requests).values([
          { ...request, key: "one", state: "completed", cost: 10 },
          { ...request, key: "two" },
          { ...request, key: "three", role: "classify" },
          { ...request, key: "four", model: "large" }
        ])

        const panel = yield* read(apps, "ai")

        assert.strictEqual(panel.values.ai_budget_percent, 40)
        assert.strictEqual(panel.values.ai_reserved_microdollars, 90)
      }).pipe(Effect.provide([runtime, ConfigProvider.layer(ConfigProvider.fromUnknown({}))]))
    }))

  it.effect("separates lifetime readings from missing or unreachable error collectors", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      const settings = ConfigProvider.layer(ConfigProvider.fromUnknown({ TELEMETRY_PROVIDER: "axiom" }))

      yield* Effect.gen(function*() {
        const health = yield* read(apps, "health")
        const resources = yield* read(apps, "infrastructure")

        assert.strictEqual(health.scope, "process")
        assert.isAtLeast(health.values.uptime_seconds, 0)
        assert.isAbove(resources.values.resident_memory_bytes, 0)
        assert.strictEqual((yield* read(apps, "errors")).freshness, "unavailable")

        const empty = yield* read(apps, "errors").pipe(
          Effect.provide(ErrorReporter.layer("test").pipe(Layer.provide(NodeServices.layer)))
        )

        assert.strictEqual(empty.freshness, "current")
        assert.strictEqual(empty.values.reported, 0)

        yield* Metric.update(
          Metric.withAttributes(
            Metric.counter("platform_error_reports_total", { incremental: true }),
            { status: "reported" }
          ),
          2
        )
        assert.strictEqual((yield* read(apps, "errors")).values.reported, 2)

        const failed = yield* read(apps, "errors").pipe(Effect.provide(ConfigProvider.layer(
          ConfigProvider.fromUnknown({ TELEMETRY_PROVIDER: "grafana", PROMETHEUS_URL: "invalid" })
        )))

        assert.strictEqual(failed.freshness, "unavailable")
        assert.isEmpty(failed.values)
      }).pipe(Effect.provide([runtime, settings]))
    }))

  it.effect("isolates missing sources and follows a delayed consumer through recovery", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres

      yield* TestClock.setTime(Date.UTC(2100, 0, 1))

      yield* Effect.gen(function*() {
        const db = yield* Database

        yield* db.transaction((tx) =>
          publish(tx, { app: "alpha", name: "workflow.report.published", id: randomUUID() })
        )
        yield* collect(apps)

        const workers = yield* read(apps, "workflows")
        assert.strictEqual(workers.values.installed_jobs_running, 0)
        assert.strictEqual(workers.values.installed_jobs_capacity, 0)
        assert.strictEqual(workers.values.machines_slots, 0)
        assert.notProperty(workers.values, "machines_utilization_percent")

        const first = yield* read(apps, "events")

        assert.strictEqual(first.freshness, "current")
        assert.strictEqual(first.values["search.pending"], 1)
        const requests = Metric.counter("platform_http_requests_total", { incremental: true })

        yield* Metric.update(Metric.withAttributes(requests, { app: "alpha", status: "5xx" }), 2)

        const local = yield* read(apps, "applications")

        assert.strictEqual(local.scope, "process")
        assert.strictEqual(local.values["alpha.errors"], 2)

        const filtered = yield* read(apps, "applications").pipe(Effect.provide(ConfigProvider.layer(
          ConfigProvider.fromUnknown({
            TELEMETRY_PROVIDER: "axiom",
            AXIOM_READ_TOKEN: randomUUID(),
            TELEMETRY_LOG_LEVEL: "WARN"
          })
        )))
        assert.strictEqual(filtered.scope, "process")
        assert.strictEqual(filtered.values["alpha.errors"], 2)

        const failed = yield* read(apps, "applications").pipe(Effect.provide(ConfigProvider.layer(
          ConfigProvider.fromUnknown({ TELEMETRY_PROVIDER: "grafana", PROMETHEUS_URL: "invalid" })
        )))

        assert.strictEqual(failed.scope, "prometheus")
        assert.strictEqual(failed.freshness, "unavailable")

        yield* TestClock.adjust("30 seconds")

        const delayed = yield* read(apps, "events")

        assert.strictEqual(delayed.values["search.seconds"], first.values["search.seconds"] + 30)

        yield* dispatch(consumers(apps, { publish: () => Effect.void }))
        // The spending panel rejects an unknown environment. The later events panel must still refresh.
        const failures = yield* collect(apps).pipe(
          Effect.provide(ConfigProvider.layer(ConfigProvider.fromUnknown({ ENVIRONMENT: "invalid" }))),
          Effect.flip
        )
        assert.deepStrictEqual(failures.map((failure) => failure._tag), ["ConfigError", "ConfigError"])
        assert.strictEqual((yield* Metric.value(Metric.gauge("platform_events_pending"))).value, 0)
        assert.strictEqual(
          (yield* Metric.value(Metric.withAttributes(
            Metric.counter("platform_gauge_failures_total"),
            { panel: "ai" }
          ))).count,
          1
        )
        yield* collect(apps)

        assert.strictEqual((yield* read(apps, "events")).values["search.pending"], 0)
        assert.strictEqual((yield* Metric.value(Metric.gauge("platform_events_pending"))).value, 0)
      }).pipe(Effect.provide([runtime, ConfigProvider.layer(ConfigProvider.fromUnknown({}))]))
    }))
})
