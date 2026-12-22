/**
 * Accept release-matched browser measurements: session-bound for apps, anonymous for share recipients.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { browserGroup, shareBrowserGroup } from "@envoyos/api/BrowserTelemetry"
import { durationBoundaries, type observation } from "@envoyos/protocol/BrowserTelemetry"
import { platformVersion } from "@envoyos/protocol/Version"
import { Conflict, RateLimited } from "@envoyos/sdk/Errors"
import { ErrorReporter } from "@envoyos/telemetry/errors/Reporter"
import { Clock, Effect, Metric, Option } from "effect"
import { HttpApi, HttpApiBuilder } from "effect/http-api"

/**
 * Record one observation from `app`. A `requests` histogram is replayed bucket by bucket at the bucket's mean, which
 * keeps every bucket count and the total duration exact.
 *
 * @internal
 */
export const observe = Effect.fnUntraced(function*(app: string, event: typeof observation.Type) {
  const duration = (attributes: Record<string, string>) =>
    Metric.withAttributes(
      Metric.histogram("platform_browser_duration_ms", { boundaries: durationBoundaries }),
      { app, ...attributes }
    )

  if (event._tag === "duration") return yield* Metric.update(duration({ operation: event.operation }), event.value)

  if (event._tag === "requests") {
    const metric = duration({ operation: "api", route: event.route, status: event.status })

    for (const [, count, sum] of event.buckets) {
      for (let index = 0; index < count; index++) yield* Metric.update(metric, sum / count)
    }

    return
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

  yield* Metric.update(
    Metric.withAttributes(Metric.counter("platform_browser_events_total", { incremental: true }), {
      app,
      operation: event._tag,
      status: "error"
    }),
    1
  )

  if (event._tag === "resource") return

  const reporter = yield* Effect.serviceOption(ErrorReporter)

  if (Option.isNone(reporter)) return

  const span = yield* Effect.currentSpan.pipe(Effect.option)

  yield* reporter.value.capture({
    app,
    platform: "browser",
    type: event.type,
    frame: event.location,
    trace: Option.isSome(span) ? { traceId: span.value.traceId, spanId: span.value.spanId } : undefined
  })
})

/**
 * Enforce a separate per-app observation budget after checking the app session and CSRF proof.
 *
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const browserTelemetry = (app: string, revision: string) => {
  const group = browserGroup(app).prefix(`/${app}`)
  let reset = 0
  let remaining = 0

  const layer = HttpApiBuilder.group(
    HttpApi.make("workspace").add(group),
    group.identifier,
    (handlers) =>
      handlers.handleAll({
        report: Effect.fnUntraced(function*({ payload }) {
          if (payload.revision !== revision) return yield* new Conflict()

          const now = yield* Clock.currentTimeMillis

          if (now >= reset) {
            remaining = 240
            reset = now + 60000
          }

          if (payload.events.length > remaining) {
            return yield* new RateLimited({ retryAfter: Math.ceil((reset - now) / 1000) })
          }

          remaining -= payload.events.length

          yield* Effect.forEach(payload.events, (event) => observe(app, event), { discard: true })

          return { accepted: payload.events.length }
        })
      })
  )

  return { group, layer }
}

/**
 * Accept share-host observations without a session. The share bundle reports the platform version as its revision,
 * because the edge image carries no deployment revision. Origin policy keeps the route on the share host.
 *
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const shareTelemetry = () => {
  const group = shareBrowserGroup

  const layer = HttpApiBuilder.group(
    HttpApi.make("workspace").add(group),
    group.identifier,
    (handlers) =>
      handlers.handleAll({
        report: Effect.fnUntraced(function*({ payload }) {
          if (payload.revision !== platformVersion) return yield* new Conflict()

          yield* Effect.forEach(payload.events, (event) => observe("share", event), { discard: true })

          return { accepted: payload.events.length }
        })
      })
  )

  return { group, layer }
}
