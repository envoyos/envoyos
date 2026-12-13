import { NodeHttpServer } from "@effect/platform-node"
import { assert, it } from "@effect/vitest"
import { read } from "@envoyos/telemetry/operations/Diagnostics"
import { ConfigProvider, Effect, Layer } from "effect"
import { FetchHttpClient, HttpRouter, HttpServer, HttpServerResponse } from "effect/http"
import { TestClock } from "effect/testing"
import { randomUUID } from "node:crypto"
import { createServer } from "node:http"

import { traceTree } from "../../src/modules/telemetry/TraceTree.ts"

it.effect("restores trace IDs from Tempo and reads only projected Axiom fields for that trace", () =>
  Effect.gen(function*() {
    const at = Date.UTC(2026, 11, 12)
    const token = randomUUID()
    const trace = "0" + "a".repeat(31)
    const searches: Array<string> = []
    const queries: Array<string> = []

    const receiver = HttpRouter.serve(
      Layer.merge(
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
        HttpRouter.add(
          "POST",
          "/v1/query/_apl",
          Effect.fnUntraced(function*(request) {
            if (request.headers.authorization !== "Bearer " + token) return HttpServerResponse.empty({ status: 401 })

            queries.push(yield* request.text)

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
      const local = ConfigProvider.fromUnknown({ ENVOYOS_TEMPO_URL: origin })
      const hits = yield* read({ kind: "search", mode: "failures" }).pipe(Effect.provide(ConfigProvider.layer(local)))

      assert.strictEqual(hits.rows[0].trace, trace)

      const search = (app: string) =>
        read({ kind: "search", mode: "all", app }).pipe(Effect.provide(ConfigProvider.layer(local)))
      assert.isTrue(yield* Effect.isFailure(search("tide\" || true")))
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
        ENVOYOS_AXIOM_DOMAIN: "us-east-1.aws.edge.axiom.co",
        ENVOYOS_AXIOM_READ_TOKEN: token,
        ENVOYOS_AXIOM_TRACES: "traces"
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

      assert.isTrue(yield* Effect.isFailure(lookup("invalid | query")))

      const result = yield* lookup(trace)

      assert.lengthOf(queries, 1)
      assert.include(queries[0], trace)
      assert.notInclude(queries[0], token)
      assert.strictEqual(result.rows[0].database?.count, 3)
      assert.strictEqual(result.rows[0].database?.totalMs, 1.25)
      assert.notInclude(JSON.stringify(result), token)

      yield* read({ kind: "search", mode: "all", app: "tide" }).pipe(
        Effect.provideService(FetchHttpClient.Fetch, forward),
        Effect.provide(ConfigProvider.layer(hosted))
      )
      assert.include(queries[1], "where app ==")
      assert.notInclude(queries[1], "error == true")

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
