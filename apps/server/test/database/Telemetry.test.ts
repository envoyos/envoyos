import { NodeHttpServer, NodeServices } from "@effect/platform-node"
import { assert, layer } from "@effect/vitest"
import * as Budgets from "@envoyos/ai/Budgets"
import { requests } from "@envoyos/ai/Schema"
import { telemetry } from "@envoyos/api/Telemetry"
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { Database } from "@envoyos/database/Database"
import { deliver } from "@envoyos/events/Dispatch"
import { publish } from "@envoyos/events/Outbox"
import { owner } from "@envoyos/identity/passkeys/Schema"
import { families, sessions } from "@envoyos/identity/Schema"
import { appCookie, proof } from "@envoyos/identity/Sessions"
import { collect } from "@envoyos/operations/Gauges"
import { read } from "@envoyos/operations/Summaries"
import { Readings as readingsSchema } from "@envoyos/protocol/Telemetry"
import { OwnerId } from "@envoyos/sdk/Identifiers"
import { ErrorReporter } from "@envoyos/telemetry/errors/Reporter"
import { Clock, ConfigProvider, Effect, Layer, Metric, Schema } from "effect"
import { HttpClient, HttpClientRequest, HttpRouter, HttpServer } from "effect/http"
import { HttpApi, HttpApiBuilder } from "effect/http-api"
import { TestClock } from "effect/testing"
import { randomUUID } from "node:crypto"

import { consumers } from "../../src/modules/events/Dispatch.ts"
import { telemetryRoutes } from "../../src/modules/telemetry/Http.ts"
import { ownerSession } from "../../src/platform/http/security/Sessions.ts"
import { configured } from "../fixtures/ServerServices.ts"
import { Postgres } from "../setup/Postgres.ts"

const apps = ["alpha"]

layer(Postgres.layer, { timeout: "90 seconds" })("Operator telemetry", (it) => {
  it.effect("counts only matching roles and models toward the AI budget percentage", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      const started = Date.UTC(2026, 11, 12)

      yield* TestClock.setTime(started)

      yield* Effect.gen(function*() {
        const db = yield* Database
        // Spending counts the workspace owner's requests, so the case runs as that owner.
        yield* db.insert(owner).values({ id: OwnerId.make(randomUUID()) }).onConflictDoNothing()
        const [{ id }] = yield* db.select({ id: owner.id }).from(owner)
        const actor = { owner: id, apps, fresh: true, trace: randomUUID() }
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

  it.effect("separates lifetime readings from a missing error collector", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      const settings = configured({
        TELEMETRY_PROVIDER: "axiom",
        TELEMETRY_ENDPOINT: "https://collector.example"
      })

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
      }).pipe(Effect.provide([runtime, settings]), Effect.provideService(Metric.MetricRegistry, new Map()))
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

        const filtered = yield* read(apps, "applications").pipe(Effect.provide(configured({
          TELEMETRY_PROVIDER: "axiom",
          TELEMETRY_ENDPOINT: "https://collector.example",
          AXIOM_READ_TOKEN: randomUUID(),
          TELEMETRY_LOG_LEVEL: "WARN"
        })))
        assert.strictEqual(filtered.scope, "process")
        assert.strictEqual(filtered.values["alpha.errors"], 2)

        yield* TestClock.adjust("30 seconds")

        const delayed = yield* read(apps, "events")

        assert.strictEqual(delayed.values["search.seconds"], first.values["search.seconds"] + 30)

        yield* Effect.forEach(
          consumers(apps, { publish: () => Effect.void }),
          ([subscriber, consume]) => deliver(subscriber, consume),
          { discard: true }
        )
        // The spending panel rejects an unknown environment. The later events panel must still refresh.
        const failures = yield* collect(apps).pipe(
          Effect.provide(ConfigProvider.layer(ConfigProvider.fromUnknown({ ENVIRONMENT: "invalid" }))),
          Effect.flip
        )
        assert.deepStrictEqual([failures].flat().map((failure) => failure._tag), ["ConfigError", "ConfigError"])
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
      }).pipe(
        Effect.provide([runtime, ConfigProvider.layer(ConfigProvider.fromUnknown({}))]),
        Effect.provideService(Metric.MetricRegistry, new Map())
      )
    }))

  it.effect("reads several panels in one request and isolates an unavailable source", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres

      yield* TestClock.setTime(yield* TestClock.withLive(Clock.currentTimeMillis))

      const now = yield* Clock.currentTimeMillis
      const server = HttpRouter.serve(
        HttpApiBuilder.layer(HttpApi.make("workspace").add(telemetry)).pipe(
          Layer.provide(telemetryRoutes(apps).layer),
          Layer.provide(ownerSession(apps))
        ),
        { disableListenLog: true, disableLogger: true }
      ).pipe(Layer.provideMerge(NodeHttpServer.layerTest), Layer.provideMerge(runtime))

      yield* Effect.gen(function*() {
        const db = yield* Database
        const client = yield* HttpClient.HttpClient
        const host = new URL(HttpServer.formatAddress((yield* HttpServer.HttpServer).address)).host
        const token = randomUUID()

        // The owner row is a singleton that another case may already hold.
        yield* db.insert(owner).values({ id: OwnerId.make(randomUUID()) }).onConflictDoNothing()
        const [{ id: actor }] = yield* db.select({ id: owner.id }).from(owner)
        const [family] = yield* db.insert(families).values({
          subject: actor,
          digest: randomUUID(),
          kind: "owner",
          verified: now,
          expires: now + 600000
        }).returning()
        yield* db.insert(sessions).values({ host, app: "system", digest: sha256Base64Url(token), family: family.id })
        const headers = { host, cookie: appCookie("system") + "=" + token, "x-csrf": proof(token, "system") }
        const readings = (panels: string) =>
          client.execute(HttpClientRequest.get("/system/telemetry/readings", { headers, urlParams: { panels } }))

        // No browser reports to this process, so only the browser panel has nothing to read.
        const response = yield* readings("health,browser")

        assert.strictEqual(response.status, 200)
        const body = yield* Schema.decodeUnknownEffect(readingsSchema)(yield* response.json)
        assert.deepStrictEqual(Object.keys(body).sort(), ["browser", "health"])
        assert.strictEqual(body.health?.freshness, "current")
        assert.strictEqual(body.browser?.freshness, "unavailable")

        assert.strictEqual((yield* readings("health,health")).status, 400)
        assert.strictEqual((yield* readings("health,unknown")).status, 400)
      }).pipe(Effect.provide(server))
    }).pipe(Effect.scoped))
})
