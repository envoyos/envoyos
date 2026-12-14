/**
 * Accept only session-bound, release-matched browser measurements.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { browserGroup } from "@envoyos/api/BrowserTelemetry"
import type { observation } from "@envoyos/protocol/BrowserTelemetry"
import { ErrorReporter } from "@envoyos/telemetry/errors/Reporter"
import { Clock, Effect, Metric, Option } from "effect"
import { HttpServerResponse } from "effect/http"
import { HttpApi, HttpApiBuilder } from "effect/http-api"

import { access } from "../system/Access.ts"

const observe = Effect.fnUntraced(function*(app: string, event: typeof observation.Type) {
  if (event._tag === "duration") {
    return yield* Metric.update(
      Metric.withAttributes(
        Metric.histogram("platform_browser_duration_ms", {
          boundaries: [10, 25, 50, 100, 200, 500, 1000, 1800, 2500, 4000, 8000, 15000, 30000]
        }),
        { app, operation: event.operation }
      ),
      event.value
    )
  }

  if (event._tag === "shift") {
    return yield* Metric.update(
      Metric.withAttributes(
        Metric.histogram("platform_browser_cls", { boundaries: [0.01, 0.05, 0.1, 0.25, 0.5, 1, 2, 5] }),
        { app }
      ),
      event.value
    )
  }

  const status = event._tag === "api_failure" ? event.status : "error"

  yield* Metric.update(
    Metric.withAttributes(Metric.counter("platform_browser_events_total", { incremental: true }), {
      app,
      operation: event._tag,
      status
    }),
    1
  )

  if (event._tag === "resource") return

  if (event._tag === "api_failure") {
    if (event.traceId) yield* Effect.annotateCurrentSpan("browser.trace_id", event.traceId)

    return
  }

  const reporter = yield* Effect.serviceOption(ErrorReporter)

  if (Option.isNone(reporter)) return

  const span = yield* Effect.orDie(Effect.currentSpan)

  yield* reporter.value.capture({
    app,
    platform: "browser",
    type: event.type,
    frame: event.location,
    trace: { traceId: span.traceId, spanId: span.spanId }
  })
})

/**
 * Enforce a separate per-app observation budget after checking the app session and CSRF proof.
 *
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const browserTelemetry = (apps: ReadonlyArray<string>, app: string, revision: string) => {
  const id = "browser:" + app
  const group = browserGroup(id).prefix(`/${app}`)
  const authorized = access(apps, app)
  let reset = 0
  let remaining = 0

  const layer = HttpApiBuilder.group(HttpApi.make("workspace").add(group), id, (handlers) => handlers.handleAll({
    report: ({ payload }) => authorized(() => Effect.gen(function*() {
      if (payload.revision !== revision) return HttpServerResponse.jsonUnsafe({ _tag: "Conflict" }, { status: 409 })

      const now = yield* Clock.currentTimeMillis

      if (now >= reset) {
        remaining = 240
        reset = now + 60000
      }

      if (payload.events.length > remaining) return HttpServerResponse.jsonUnsafe({ _tag: "Limited" }, { status: 429 })

      remaining -= payload.events.length

      yield* Effect.forEach(payload.events, (event) => observe(app, event), { discard: true })

      return { accepted: payload.events.length }
    }))
  }))

  return { group, layer }
}
