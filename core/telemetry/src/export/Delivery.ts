/**
 * Independent bounded OTLP batches keep telemetry failures outside application request lifetimes.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { platformVersion } from "@envoyos/protocol/Version"
import { Clock, Effect, Metric } from "effect"
import { FetchHttpClient, HttpClient, HttpClientRequest } from "effect/http"

import { attributes } from "../Attributes.ts"
import { snapshot } from "./Metrics.ts"

const scope = { name: "@envoyos/telemetry", version: platformVersion }

/**
 * Provide synchronous bounded buffers to Effect logger and tracer callbacks.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const delivery = Effect.fnUntraced(function*(endpoint: string, resourceFields: Record<string, string>) {
  const resource = { attributes: attributes(resourceFields) }
  const started = String(yield* Clock.currentTimeNanos)
  const context = yield* Effect.context<never>()
  const client = HttpClient.filterStatusOk(HttpClient.withScope(yield* HttpClient.HttpClient))

  const send = (signal: string, body: object, size: number) =>
    client.execute(
      HttpClientRequest.post(endpoint + "/v1/" + signal).pipe(HttpClientRequest.bodyJsonUnsafe(body))
    ).pipe(
      Effect.scoped,
      Effect.asVoid,
      Effect.timeout("2 seconds"),
      Effect.interruptible,
      Effect.provideService(FetchHttpClient.RequestInit, { redirect: "error" }),
      Effect.provideService(HttpClient.TracerPropagationEnabled, false),
      Effect.provideService(HttpClient.TracerDisabledWhen, () => true),
      Effect.catch(() =>
        Metric.update(
          Metric.withAttributes(Metric.counter("platform_telemetry_dropped_total", { incremental: true }), { signal }),
          size
        )
      )
    )

  const channel = (signal: "traces" | "logs") => {
    const items: Array<object> = []
    const drops = Metric.withAttributes(Metric.counter("platform_telemetry_dropped_total", { incremental: true }), {
      signal
    })
    const offer = (item: object) => {
      if (items.length >= 512) drops.updateUnsafe(1, context)
      else items.push(item)
    }

    const flush = Effect.suspend(() => {
      if (!items.length) return Effect.void

      const batch = items.splice(0, 512)
      const body = signal === "logs"
        ? { resourceLogs: [{ resource, scopeLogs: [{ scope, logRecords: batch }] }] }
        : { resourceSpans: [{ resource, scopeSpans: [{ scope, spans: batch }] }] }

      return send(signal, body, batch.length)
    })

    return { offer, flush }
  }

  const logs = channel("logs")
  const spans = channel("traces")
  const metrics = Effect.gen(function*() {
    yield* Metric.update(
      Metric.withAttributes(Metric.gauge("platform_heartbeat_timestamp_seconds"), { role: resourceFields.role }),
      (yield* Clock.currentTimeMillis) / 1000
    )

    const points = yield* snapshot(started)

    yield* send(
      "metrics",
      { resourceMetrics: [{ resource, scopeMetrics: [{ scope, metrics: points }] }] },
      points.length
    )
  })

  const flush = Effect.all([logs.flush, spans.flush, metrics], { concurrency: 3, discard: true })

  yield* Effect.addFinalizer(() => flush.pipe(Effect.interruptible, Effect.timeoutOption("2500 millis"), Effect.asVoid))

  for (const [work, delay] of [[logs.flush, 1000], [spans.flush, 1000], [metrics, 15000]] as const) {
    yield* Effect.forkScoped(Effect.sleep(delay).pipe(Effect.andThen(Effect.uninterruptible(work)), Effect.forever))
  }

  return { log: logs.offer, span: spans.offer }
})
