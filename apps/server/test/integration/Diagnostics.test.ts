import { NodeHttpServer } from "@effect/platform-node"
import { assert, it } from "@effect/vitest"
import { attemptSpan, submissionTrace } from "@envoyos/database/TraceContext"
import { delivery } from "@envoyos/telemetry/export/Delivery"
import { httpLog } from "@envoyos/telemetry/LogPolicy"
import { requests } from "@envoyos/telemetry/operations/Axiom"
import { read } from "@envoyos/telemetry/operations/Diagnostics"
import { snapshot } from "@envoyos/telemetry/operations/Process"
import { observeHttp, telemetry } from "@envoyos/telemetry/Telemetry"
import { expectFailure } from "@envoyos/testing/Failures"
import { ConfigProvider, Effect, Layer } from "effect"
import { FetchHttpClient, HttpRouter, HttpServer, HttpServerResponse } from "effect/http"
import { TestClock } from "effect/testing"
import { randomUUID } from "node:crypto"
import { createServer } from "node:http"

import { emitInstalled } from "../../src/modules/telemetry/Installed.ts"
import { traceTree } from "../../src/modules/telemetry/TraceTree.ts"

it.effect("restores trace IDs from Tempo and reads only projected Axiom fields for that trace", () =>
  Effect.gen(function*() {
    const at = Date.UTC(2026, 11, 12)
    const token = randomUUID()
    const trace = "0" + "a".repeat(31)
    const searches: Array<string> = []
    const queries: Array<string> = []

    const receiver = HttpRouter.serve(
      Layer.mergeAll(
        HttpRouter.add(
          "GET",
          "/api/search",
          (request) => {
            searches.push(new URL(request.url, "http://localhost").searchParams.get("q") ?? "")
            return Effect.succeed(HttpServerResponse.jsonUnsafe({
              traces: [{
                traceID: trace.slice(1),
                startTimeUnixNano: String(at) + "000000",
                durationMs: 9,
                rootTraceName: "POST /tide/ingest",
                spanSet: {
                  spans: [
                    { name: "Accounts.list", attributes: [{ key: "outcome", value: { stringValue: "Failed" } }] },
                    {
                      name: "POST /tide/ingest",
                      startTimeUnixNano: String(at) + "000000",
                      attributes: [{ key: "outcome", value: { stringValue: "Success" } }]
                    }
                  ]
                }
              }]
            }))
          }
        ),
        HttpRouter.add("GET", "/loki/api/v1/query_range", () => Effect.succeed(HttpServerResponse.jsonUnsafe({
          status: "success",
          data: {
            result: [{
              stream: { service_name: "workspace-server" },
              values: [[String(at) + "000000", token, {
                trace_id: trace,
                operation: "Worker.process",
                severity_text: "Warn",
                service: "scheduler",
                requestId: token,
                body: "private-message"
              }]]
            }]
          }
        }))),
        HttpRouter.add(
          "POST",
          "/v1/query/_apl",
          Effect.fnUntraced(function*(request) {
            if (request.headers.authorization !== "Bearer " + token) return HttpServerResponse.empty({ status: 401 })

            const body = yield* request.text
            queries.push(body)

            if (body.includes("summarize")) {
              return HttpServerResponse.jsonUnsafe({
                tables: [{
                  fields: ["_time", "requests", "errors", "p95", "app", "token"].map((name) => ({ name })),
                  columns: [[new Date(at).toISOString()], [8], [2], [250], ["tide"], [token]]
                }]
              })
            }

            return HttpServerResponse.jsonUnsafe({
              tables: [{
                fields: ["_time", "trace", "operation", "db.query.count", "db.query.total_ms", "body"].map((name) => ({
                  name
                })),
                columns: [[new Date(at).toISOString()], [trace], ["Runs.submit"], [3], [1.25], [token]]
              }]
            })
          })
        )
      ),
      { disableLogger: true, disableListenLog: true }
    ).pipe(Layer.provideMerge(NodeHttpServer.layer(() => createServer(), { port: 0, host: "127.0.0.1" })))

    yield* TestClock.setTime(at)

    yield* Effect.gen(function*() {
      const origin = yield* HttpServer.addressFormattedWith(Effect.succeed)
      const local = ConfigProvider.fromUnknown({
        TELEMETRY_PROVIDER: "grafana",
        AXIOM_READ_TOKEN: token,
        LOKI_URL: origin,
        TEMPO_URL: origin
      })
      const logs = yield* read({ kind: "logs", trace }).pipe(Effect.provide(ConfigProvider.layer(local)))
      assert.containsSubset(logs.rows[0], {
        trace,
        operation: "Worker.process",
        outcome: "Warn",
        service: "scheduler",
        requestId: token
      })
      assert.notInclude(JSON.stringify(logs), "private-message")

      const hits = yield* read({ kind: "search", mode: "failures" }).pipe(Effect.provide(ConfigProvider.layer(local)))

      assert.strictEqual(hits.rows[0].trace, trace)

      const search = (app: string) =>
        read({ kind: "search", mode: "all", app }).pipe(Effect.provide(ConfigProvider.layer(local)))
      yield* search("tide\" || true").pipe(expectFailure({ _tag: "IntegrationError", reason: "Invalid" }))
      const recent = yield* search("tide")
      assert.strictEqual(recent.rows[0].app, "tide")
      assert.strictEqual(recent.rows[0].durationMs, 9)
      assert.strictEqual(recent.rows[0].outcome, "Success")
      assert.include(searches[1], "span.outcome")
      assert.lengthOf(searches, 2)
      assert.include(searches[0], "status = error")
      assert.include(searches[1], "span.app = \"tide\"")
      assert.include(searches[1], "name != \"OPTIONS unmatched\"")
      assert.notInclude(searches[1], "duration")
      assert.notInclude(searches[1], "status")

      const hosted = ConfigProvider.fromUnknown({
        TELEMETRY_PROVIDER: "axiom",
        AXIOM_DOMAIN: "us-east-1.aws.edge.axiom.co",
        AXIOM_READ_TOKEN: token,
        AXIOM_LOGS: "logs",
        AXIOM_TRACES: "traces"
      })
      const forward: typeof fetch = (input, init) => {
        const target = new URL(String(input))

        assert.strictEqual(target.href, "https://us-east-1.aws.edge.axiom.co/v1/query/_apl?format=tabular")
        assert.strictEqual(init?.redirect, "manual")

        return fetch(origin + target.pathname, init)
      }

      const lookup = (id: string) =>
        read({ kind: "trace", id }).pipe(
          Effect.provideService(FetchHttpClient.Fetch, forward),
          Effect.provide(ConfigProvider.layer(hosted))
        )

      yield* lookup("invalid | query").pipe(expectFailure({ _tag: "IntegrationError", reason: "Invalid" }))

      const result = yield* lookup(trace)

      assert.lengthOf(queries, 1)
      assert.include(queries[0], trace)
      assert.notInclude(queries[0], token)
      assert.include(queries[0], "attributes.custom")
      assert.notMatch(queries[0], /,\s*null\)/)
      assert.strictEqual(result.rows[0].database?.count, 3)
      assert.strictEqual(result.rows[0].database?.totalMs, 1.25)
      assert.notInclude(JSON.stringify(result), token)

      yield* read({ kind: "search", mode: "all", app: "tide" }).pipe(
        Effect.provideService(FetchHttpClient.Fetch, forward),
        Effect.provide(ConfigProvider.layer(hosted))
      )
      assert.include(queries[1], "where app ==")
      assert.notInclude(queries[1], "error == true")

      const summary = yield* requests("overview", ["tide"], at - 60000, at).pipe(
        Effect.provideService(FetchHttpClient.Fetch, forward),
        Effect.provide(ConfigProvider.layer(hosted))
      )
      assert.deepStrictEqual(summary.values, { requests: 8, server_errors: 2, p95_seconds: 0.25 })
      assert.include(queries[2], "['logs']")

      const row = result.rows[0]
      const tree = traceTree({
        ...result,
        rows: [
          { ...row, at: row.at + 1, parent: "root" },
          { ...row, operation: "Request", span: "root", database: null }
        ]
      })

      assert.include(tree, "+1ms    Runs.submit")
      assert.include(tree, "SQL ×3 total 1.25ms")
    }).pipe(Effect.provide(receiver))
  }))

it.effect("serves correlated local logs and traces even with stale remote settings", () =>
  Effect.gen(function*() {
    yield* TestClock.setTime(Date.UTC(2026, 11, 12))

    const marker = randomUUID()
    yield* Effect.gen(function*() {
      yield* Effect.annotateCurrentSpan({ app: "tide" })
      yield* Effect.logWarning(marker).pipe(Effect.annotateLogs({ app: "tide", operation: "Accounts.list" }))
    }).pipe(Effect.withSpan("Accounts.list"))

    yield* observeHttp("tide", "/tide/ingest", 503, 50)

    const overview = yield* snapshot("overview", ["tide"])

    assert.strictEqual(overview.values.requests, 1)
    assert.strictEqual(overview.values.server_errors, 1)
    assert.closeTo(overview.values.p95_seconds, 0.04875, 0.00001)

    const logs = yield* read({ kind: "logs", app: "tide", level: "warning" })
    const traces = yield* read({ kind: "search", mode: "all", app: "tide" })
    assert.strictEqual(logs.source, "local")
    assert.lengthOf(logs.rows, 1)
    assert.notInclude(JSON.stringify(logs), marker)
    assert.strictEqual(logs.rows[0].trace, traces.rows[0].trace)
    const detail = yield* read({ kind: "trace", id: logs.rows[0].trace ?? "" })
    assert.strictEqual(detail.rows[0].operation, "Accounts.list")
    assert.lengthOf((yield* read({ kind: "logs", trace: logs.rows[0].trace ?? "" })).rows, 1)
    assert.isEmpty((yield* read({ kind: "logs", trace: "f".repeat(32) })).rows)
    assert.isEmpty((yield* read({ kind: "logs", level: "error" })).rows)
    assert.isEmpty((yield* read({ kind: "search", mode: "failures" })).rows)

    yield* Effect.void.pipe(Effect.withSpan("Workflows.deliver"))
    yield* Effect.void.pipe(Effect.withSpan("Notifications.deliver"), Effect.withSpan("Notifications.poll"))
    const visible = (yield* read({ kind: "search", mode: "all" })).rows.map((row) => row.operation)
    assert.notInclude(visible, "Workflows.deliver")
    assert.notInclude(visible, "Notifications.poll")
    assert.include(visible, "Notifications.deliver")
    yield* Effect.fail("poll failed").pipe(Effect.withSpan("Workflows.deliver"), Effect.ignore)
    assert.include(
      (yield* read({ kind: "search", mode: "failures" })).rows.map((row) => row.operation),
      "Workflows.deliver"
    )

    const runId = randomUUID()
    const parent = yield* submissionTrace.pipe(Effect.withSpan("Runs.submit"))
    const attempt = yield* submissionTrace.pipe(attemptSpan("Agents.attempt", parent, "tide", 1, { runId }))
    const worker = yield* submissionTrace.pipe(
      Effect.withSpan("Provider.invoke", { attributes: { provider: "fixture" } }),
      attemptSpan("Worker.document.write", attempt, "tide", 1, { runId })
    )
    const tree = yield* read({ kind: "trace", id: parent!.split(":")[0] })
    const assigned = tree.rows.find((row) => row.operation === "Worker.document.write")
    assert.strictEqual(assigned?.parent, attempt!.split(":")[1])
    assert.containsSubset(tree.rows.find((row) => row.span === worker!.split(":")[1])!, {
      operation: "Provider.invoke",
      parent: assigned?.span,
      runId,
      provider: "fixture"
    })
    assert.strictEqual(attempt!.split(":")[0], parent!.split(":")[0])
    assert.containsSubset(tree.rows.find((row) => row.span === attempt!.split(":")[1])!, {
      parent: parent!.split(":")[1],
      runId
    })
    const installation = randomUUID()
    const timing = { outcome: "Success", durationMs: 14.75 }

    const extra = yield* emitInstalled(installation, "journal", "document.write", {
      ...timing,
      app: "system",
      prompt: marker
    }).pipe(expectFailure({ _tag: "SchemaError" }))

    assert.strictEqual(extra.message, "Expected no excess property\n  at [\"app\"]")
    assert.isTrue(yield* emitInstalled(installation, "journal", "document.write", timing))

    const observed = yield* read({ kind: "logs", app: "journal" })

    assert.lengthOf(observed.rows, 1)
    assert.containsSubset(observed.rows[0], {
      installationId: installation,
      operation: "document.write",
      measuredMs: 14.75
    })
    assert.notInclude(JSON.stringify(observed), marker)
  }).pipe(
    Effect.provide(
      telemetry({ revision: "test", role: "server" }).pipe(
        Layer.provideMerge(ConfigProvider.layer(ConfigProvider.fromUnknown({
          TELEMETRY_PROVIDER: "local",
          TELEMETRY_ENDPOINT: "invalid",
          AXIOM_READ_TOKEN: randomUUID(),
          TRACE_SAMPLE: "1"
        })))
      )
    )
  ))

it.effect("keeps production failures and slow requests without logging ordinary traffic", () =>
  Effect.gen(function*() {
    const summary = yield* httpLog
    yield* summary(200, 199)
    yield* summary(200, 200)
    yield* summary(404, 1)
    yield* summary(503, 1)
    yield* Effect.logInfo("ready")
    const logs = yield* read({ kind: "logs" })
    assert.deepStrictEqual(logs.rows.map((row) => row.outcome), ["Error", "Warn", "Warn"])
    const disabled = yield* httpLog.pipe(
      Effect.provide(ConfigProvider.layer(ConfigProvider.fromUnknown({ HTTP_LOG_MODE: "off" })))
    )
    yield* disabled(500, 200)
    assert.lengthOf((yield* read({ kind: "logs" })).rows, 3)

    yield* Effect.logError("Notifications.poll failed")
    yield* Effect.logWarning("Telegram reply failed")
    yield* Effect.logError("Workload heartbeat failed")
    yield* Effect.logError("Unreviewed.poll failed")

    const recent = (yield* read({ kind: "logs" })).rows.slice(0, 4)
    assert.deepStrictEqual(recent.map((row) => row.operation), [
      "runtime",
      "Workloads.heartbeat",
      "Telegram.reply",
      "Notifications.poll"
    ])
  }).pipe(
    Effect.provide(
      telemetry({ revision: "test", role: "server" }).pipe(
        Layer.provideMerge(ConfigProvider.layer(ConfigProvider.fromUnknown({
          ENVIRONMENT: "production",
          HTTP_SLOW_MS: "200",
          LOG_LEVEL: "OFF",
          TELEMETRY_LOG_LEVEL: "WARN"
        })))
      )
    )
  ))

it.effect("exports one heartbeat role and only approved operational messages over OTLP", () =>
  Effect.gen(function*() {
    const payloads: Array<string> = []
    const logs: Array<string> = []
    const receiver = HttpRouter.serve(
      Layer.merge(
        HttpRouter.add(
          "POST",
          "/v1/metrics",
          Effect.fnUntraced(function*(request) {
            payloads.push(yield* request.text)
            return HttpServerResponse.jsonUnsafe({})
          })
        ),
        HttpRouter.add(
          "POST",
          "/v1/logs",
          Effect.fnUntraced(function*(request) {
            logs.push(yield* request.text)
            return HttpServerResponse.jsonUnsafe({})
          })
        )
      ),
      { disableLogger: true, disableListenLog: true }
    ).pipe(Layer.provideMerge(NodeHttpServer.layer(() => createServer(), { port: 0, host: "127.0.0.1" })))

    const marker = randomUUID()

    yield* HttpServer.addressFormattedWith((origin) =>
      Effect.gen(function*() {
        yield* Effect.logError("identity-command-failed").pipe(Effect.annotateLogs({ reason: "ConnectionError" }))
        yield* Effect.logError("identity-command-failed").pipe(Effect.annotateLogs({ reason: marker }))
        yield* Effect.logError("Webhooks.poll failed", marker)
        yield* Effect.logWarning("Search provider unavailable, using PostgreSQL")
        yield* Effect.logError(marker + ".poll failed")
      }).pipe(
        Effect.provide(
          telemetry({ revision: "test", role: "server" }).pipe(
            Layer.provide(ConfigProvider.layer(ConfigProvider.fromUnknown({
              TELEMETRY_PROVIDER: "axiom",
              TELEMETRY_ENDPOINT: origin,
              LOG_LEVEL: "OFF",
              TELEMETRY_LOG_LEVEL: "WARN"
            })))
          )
        )
      )
    ).pipe(Effect.provide(receiver))

    assert.lengthOf(payloads, 1)
    assert.include(payloads[0], "platform_heartbeat_timestamp_seconds")
    assert.lengthOf(payloads[0].match(/"key":"role"/g) ?? [], 1)

    assert.lengthOf(logs, 1)
    assert.include(logs[0], "\"key\":\"reason\",\"value\":{\"stringValue\":\"ConnectionError\"}")
    assert.include(logs[0], "\"body\":{\"stringValue\":\"Webhooks.poll failed\"}")
    assert.include(logs[0], "\"key\":\"operation\",\"value\":{\"stringValue\":\"Webhooks.poll\"}")
    assert.include(logs[0], "\"body\":{\"stringValue\":\"Search provider unavailable, using PostgreSQL\"}")
    assert.include(logs[0], "\"body\":{\"stringValue\":\"runtime\"}")
    assert.notInclude(logs[0], marker)
  }))

it.effect("reports dropped exports locally when the collector refuses a bounded batch", () =>
  Effect.gen(function*() {
    const received: Array<string> = []
    const receiver = HttpRouter.serve(
      HttpRouter.add(
        "POST",
        "/v1/logs",
        Effect.fnUntraced(function*(request) {
          received.push(yield* request.text)
          return HttpServerResponse.empty({ status: 503 })
        })
      ),
      { disableLogger: true, disableListenLog: true }
    ).pipe(Layer.provideMerge(NodeHttpServer.layer(() => createServer(), { port: 0, host: "127.0.0.1" })))
    const before = (yield* snapshot("telemetry", [])).values.logs_dropped ?? 0
    yield* HttpServer.addressFormattedWith((origin) => Effect.scoped(Effect.gen(function*() {
      const queue = yield* delivery(origin, {})
      queue.log({ body: { stringValue: "first" } })
      queue.log({ body: { stringValue: "excess" } })
    }))).pipe(
      Effect.provide([
        receiver,
        FetchHttpClient.layer,
        ConfigProvider.layer(ConfigProvider.fromUnknown({ TELEMETRY_EXPORT_PER_MINUTE: "1" }))
      ])
    )
    assert.lengthOf(received, 1)
    assert.include(received[0], "first")
    assert.notInclude(received[0], "excess")
    assert.strictEqual((yield* snapshot("telemetry", [])).values.logs_dropped, before + 2)
  }))

it.effect("exports the metrics heartbeat while a log storm spends the log budget", () =>
  Effect.gen(function*() {
    const metrics: Array<string> = []
    const receiver = HttpRouter.serve(
      Layer.merge(
        HttpRouter.add("POST", "/v1/logs", Effect.succeed(HttpServerResponse.jsonUnsafe({}))),
        HttpRouter.add(
          "POST",
          "/v1/metrics",
          Effect.fnUntraced(function*(request) {
            metrics.push(yield* request.text)
            return HttpServerResponse.jsonUnsafe({})
          })
        )
      ),
      { disableLogger: true, disableListenLog: true }
    ).pipe(Layer.provideMerge(NodeHttpServer.layer(() => createServer(), { port: 0, host: "127.0.0.1" })))

    yield* HttpServer.addressFormattedWith((origin) => Effect.scoped(Effect.gen(function*() {
      const queue = yield* delivery(origin, {})
      for (let line = 0; line < 500; line++) queue.log({ body: { stringValue: "storm" } })
    }))).pipe(
      Effect.provide([
        receiver,
        FetchHttpClient.layer,
        ConfigProvider.layer(ConfigProvider.fromUnknown({ TELEMETRY_EXPORT_PER_MINUTE: "100" }))
      ])
    )

    assert.lengthOf(metrics, 1)
    assert.include(metrics[0], "platform_heartbeat_timestamp_seconds")
  }))
