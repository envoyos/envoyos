/**
 * Accept release-matched browser measurements: session-bound for apps, anonymous for share recipients.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { browserGroup, shareBrowser } from "@envoyos/api/BrowserTelemetry"
import { durationBoundaries, type Observation } from "@envoyos/protocol/BrowserTelemetry"
import { platformVersion } from "@envoyos/protocol/Version"
import { Conflict, RateLimited } from "@envoyos/sdk/Errors"
import { ErrorReporter } from "@envoyos/telemetry/errors/Reporter"
import { Clock, Effect, Metric, Option } from "effect"
import { HttpApi, HttpApiBuilder } from "effect/http-api"

/**
 * Matches a browser's request route against the routes the server serves and returns the matching template, or
 * `other`. A route label becomes a metric series that lives as long as the process, so only served routes may name
 * one. A template parameter matches any segment.
 *
 * @internal
 */
export const servedRoutes = (templates: Iterable<string>) => {
  let parsed: ReadonlyArray<{ readonly template: string; readonly segments: ReadonlyArray<string> }> | undefined

  return (route: string) => {
    parsed ??= [...templates].map((template) => ({ template, segments: template.split("/") }))

    const segments = route.split("/")
    const match = parsed.find((candidate) =>
      candidate.segments.length === segments.length &&
      candidate.segments.every((segment, index) => segment.startsWith(":") || segment === segments[index])
    )

    return match?.template ?? "other"
  }
}

// One share request may carry 16 histograms of 14 buckets of 1,000 requests each. Replaying all of them would cost
// 224,000 metric updates, so a batch replays at most this many and drops the rest.
const replayBudget = 1000

/**
 * Record a batch of observations from `app`. A `requests` histogram is replayed bucket by bucket at the bucket's mean,
 * which keeps bucket counts and the total duration exact up to the batch's replay budget of 1,000 samples. `route`
 * labels come from `served`. Events the page reports it `dropped` count under `platform_browser_dropped_total`.
 *
 * @internal
 */
export const record = Effect.fnUntraced(function*(
  app: string,
  events: ReadonlyArray<typeof Observation.Type>,
  served: (route: string) => string,
  dropped = 0
) {
  let budget = replayBudget

  if (dropped) {
    yield* Metric.update(
      Metric.withAttributes(Metric.counter("platform_browser_dropped_total", { incremental: true }), { app }),
      dropped
    )
  }

  for (const event of events) {
    if (event._tag !== "requests") {
      yield* observe(app, event)
      continue
    }

    const metric = Metric.withAttributes(
      Metric.histogram("platform_browser_duration_ms", { boundaries: durationBoundaries }),
      { app, operation: "api", route: served(event.route), status: event.status }
    )

    for (const [, count, sum] of event.buckets) {
      const replayed = Math.min(count, budget)

      budget -= replayed

      for (let index = 0; index < replayed; index++) yield* Metric.update(metric, sum / count)
    }
  }
})

const observe = Effect.fnUntraced(function*(
  app: string,
  event: Exclude<typeof Observation.Type, { readonly _tag: "requests" }>
) {
  if (event._tag === "duration") {
    return yield* Metric.update(
      Metric.withAttributes(
        Metric.histogram("platform_browser_duration_ms", { boundaries: durationBoundaries }),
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
export const browserTelemetry = (app: string, revision: string, served: (route: string) => string) => {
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

          yield* record(app, payload.events, served, payload.dropped)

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
export const shareTelemetry = (served: (route: string) => string) => {
  const group = shareBrowser

  const layer = HttpApiBuilder.group(
    HttpApi.make("workspace").add(group),
    group.identifier,
    (handlers) =>
      handlers.handleAll({
        report: Effect.fnUntraced(function*({ payload }) {
          if (payload.revision !== platformVersion) return yield* new Conflict()

          yield* record("share", payload.events, served, payload.dropped)

          return { accepted: payload.events.length }
        })
      })
  )

  return { group, layer }
}
