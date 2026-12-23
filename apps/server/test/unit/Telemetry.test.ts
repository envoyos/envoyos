/**
 * Tests truncated log reads and the browser request histogram.
 */
import { assert, it } from "@effect/vitest"
import * as Diagnostics from "@envoyos/operations/Diagnostics"
import { createHistory, LocalHistory } from "@envoyos/telemetry/Local"
import { TelemetryConfig } from "@envoyos/telemetry/TelemetryConfig"
import { ConfigProvider, Effect, Layer, Metric } from "effect"
import { FetchHttpClient } from "effect/http"

import { record, servedRoutes } from "../../src/modules/telemetry/Browser.ts"

// Routes the server serves, as the API contract declares them.
const served = servedRoutes(["GET /system/runs/:run", "POST /system/notifications/:id/read"])

const durations = Effect.map(
  Metric.snapshot,
  (rows) => rows.filter((metric) => metric.id === "platform_browser_duration_ms")
)

const local = (logs: number) => {
  const history = createHistory()

  for (let index = 0; index < logs; index++) history.log({ at: 0, operation: "GET /status" }, 9)

  return Layer.mergeAll(
    TelemetryConfig.layer.pipe(
      Layer.provide(ConfigProvider.layer(ConfigProvider.fromUnknown({ TELEMETRY_PROVIDER: "local" })))
    ),
    Layer.succeed(LocalHistory, history),
    FetchHttpClient.layer
  )
}

it.effect("reports a capped log read as truncated", () =>
  Effect.gen(function*() {
    const capped = yield* Diagnostics.read({ kind: "logs" }, "5m").pipe(Effect.provide(local(150)))
    const complete = yield* Diagnostics.read({ kind: "logs" }, "5m").pipe(Effect.provide(local(100)))

    assert.lengthOf(capped.rows, 100)
    assert.isTrue(capped.truncated)
    assert.lengthOf(complete.rows, 100)
    assert.isFalse(complete.truncated)
  }))

it.effect("records a browser request histogram with its exact count and total duration", () =>
  Effect.gen(function*() {
    yield* record("console", [{
      _tag: "requests",
      route: "GET /system/runs/:id",
      status: "2xx",
      buckets: [[2, 60, 2400], [5, 40, 16000]]
    }], served)

    const row = (yield* Metric.snapshot).find((metric) =>
      metric.id === "platform_browser_duration_ms" && metric.attributes?.route === "GET /system/runs/:run"
    )

    assert.strictEqual(row?.type, "Histogram")
    if (row?.type !== "Histogram") return
    assert.deepStrictEqual(
      { count: row.state.count, sum: row.state.sum, status: row.attributes?.status },
      { count: 100, sum: 18400, status: "2xx" }
    )
  }).pipe(Effect.provideService(Metric.MetricRegistry, new Map())))

it.effect("labels a request by the route template it matches and every other path as other", () =>
  Effect.gen(function*() {
    const requests = (route: string) => ({ _tag: "requests", route, status: "2xx", buckets: [[2, 1, 40]] }) as const

    yield* record("share", [
      requests("GET /system/runs/:id"),
      requests("POST /system/notifications/:id/read"),
      ...Array.from({ length: 14 }, (_, index) => requests("GET /invented/" + index))
    ], served)

    const routes = (yield* durations).map((metric) => metric.attributes?.route).toSorted()

    assert.deepStrictEqual(routes, ["GET /system/runs/:run", "POST /system/notifications/:id/read", "other"])
  }).pipe(Effect.provideService(Metric.MetricRegistry, new Map())))

it.effect("replays at most 1,000 request samples from one batch", () =>
  Effect.gen(function*() {
    const busy = {
      _tag: "requests",
      route: "GET /system/runs/:id",
      status: "2xx",
      buckets: [[2, 1000, 40000]]
    } as const

    yield* record("share", Array.from({ length: 16 }, () => busy), served)

    const [row] = yield* durations

    assert.strictEqual(row?.type === "Histogram" ? row.state.count : undefined, 1000)
  }).pipe(Effect.provideService(Metric.MetricRegistry, new Map())))
