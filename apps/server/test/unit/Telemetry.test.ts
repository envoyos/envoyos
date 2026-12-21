import { assert, it } from "@effect/vitest"
import * as Diagnostics from "@envoyos/operations/Diagnostics"
import { createHistory, LocalHistory } from "@envoyos/telemetry/Local"
import { TelemetryConfig } from "@envoyos/telemetry/TelemetryConfig"
import { ConfigProvider, Effect, Layer } from "effect"
import { FetchHttpClient } from "effect/http"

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
