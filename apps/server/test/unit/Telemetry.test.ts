/**
 * Tests truncated log reads and the browser request histogram.
 */
import { assert, it } from "@effect/vitest"
import * as Diagnostics from "@envoyos/operations/Diagnostics"
import { createHistory, LocalHistory } from "@envoyos/telemetry/Local"
import { TelemetryConfig } from "@envoyos/telemetry/TelemetryConfig"
import { ConfigProvider, Effect, Layer, Metric } from "effect"
import { FetchHttpClient } from "effect/http"

import { observe } from "../../src/modules/telemetry/Browser.ts"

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
    yield* observe("console", {
      _tag: "requests",
      route: "GET /system/runs/:id",
      status: "2xx",
      buckets: [[2, 60, 2400], [5, 40, 16000]]
    })

    const row = (yield* Metric.snapshot).find((metric) =>
      metric.id === "platform_browser_duration_ms" && metric.attributes?.route === "GET /system/runs/:id"
    )

    assert.strictEqual(row?.type, "Histogram")
    if (row?.type !== "Histogram") return
    assert.deepStrictEqual(
      { count: row.state.count, sum: row.state.sum, status: row.attributes?.status },
      { count: 100, sum: 18400, status: "2xx" }
    )
  }).pipe(Effect.provideService(Metric.MetricRegistry, new Map())))
