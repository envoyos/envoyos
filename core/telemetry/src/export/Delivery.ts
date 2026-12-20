/**
 * Independent bounded OTLP batches keep telemetry failures outside application request lifetimes.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { serviceDefaults, ServiceSettings } from "@envoyos/protocol/HostProviders"
import { platformVersion } from "@envoyos/protocol/Version"
import { Clock, Config, Effect, Metric, Option, Redacted, Schema } from "effect"
import { FetchHttpClient, HttpClient, HttpClientRequest } from "effect/http"

import { attributes } from "../Attributes.ts"
import { developmentHost, hostSampler } from "../DevelopmentHost.ts"
import { dataset, domain } from "../operations/Axiom.ts"
import { snapshot } from "./Metrics.ts"

const rejection = Schema.optionalKey(Schema.Union([Schema.Number, Schema.NumberFromString]))
const response = Schema.fromJsonString(Schema.Struct({
  partialSuccess: Schema.optionalKey(
    Schema.Struct({ rejectedSpans: rejection, rejectedLogRecords: rejection, rejectedDataPoints: rejection })
  )
}))

const scope = { name: "@envoyos/telemetry", version: platformVersion }

/**
 * Provide synchronous bounded buffers to Effect logger and tracer callbacks.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const delivery = Effect.fnUntraced(function*(endpoint: string, resourceFields: Record<string, string>) {
  const batchSize = yield* Config.schema(
    Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 4096 })),
    "TELEMETRY_BATCH_SIZE"
  ).pipe(Config.withDefault(512))
  const flushMs = yield* Config.schema(
    Schema.Int.check(Schema.isBetween({ minimum: 100, maximum: 60000 })),
    "TELEMETRY_FLUSH_MS"
  ).pipe(Config.withDefault(1000))
  const metricsMs = yield* Config.schema(
    Schema.Int.check(Schema.isBetween({ minimum: 1000, maximum: 600000 })),
    "TELEMETRY_METRICS_MS"
  ).pipe(Config.withDefault(15000))
  const resource = { attributes: attributes(resourceFields) }
  const perMinute = yield* Config.schema(ServiceSettings.fields.exportPerMinute, "TELEMETRY_EXPORT_PER_MINUTE").pipe(
    Config.withDefault(serviceDefaults.exportPerMinute)
  )
  const started = String(yield* Clock.currentTimeNanos)
  const context = yield* Effect.context<never>()
  const client = HttpClient.filterStatusOk(HttpClient.withScope(yield* HttpClient.HttpClient))

  const token = yield* Config.option(Config.Redacted("AXIOM_DIRECT_TOKEN"))
  const direct = Option.isSome(token) && endpoint === "https://" + (yield* Config.schema(domain, "AXIOM_DOMAIN"))
  const names = direct ?
    {
      logs: yield* Config.schema(dataset, "AXIOM_LOGS"),
      traces: yield* Config.schema(dataset, "AXIOM_TRACES"),
      metrics: yield* Config.schema(dataset, "AXIOM_METRICS")
    } :
    undefined

  const send = (signal: "logs" | "traces" | "metrics", body: object, size: number) =>
    client.execute(
      HttpClientRequest.post(endpoint + "/v1/" + signal).pipe(
        HttpClientRequest.bodyJsonUnsafe(body),
        (request) =>
          names && Option.isSome(token) ?
            request.pipe(
              HttpClientRequest.bearerToken(Redacted.value(token.value)),
              HttpClientRequest.setHeader(
                signal === "metrics" ? "x-axiom-metrics-dataset" : "x-axiom-dataset",
                names[signal]
              )
            ) :
            request
      )
    ).pipe(
      Effect.flatMap((result) => result.text),
      Effect.scoped,
      Effect.flatMap((text) => Schema.decodeUnknownEffect(response)(text || "{}")),
      Effect.flatMap(({ partialSuccess }) => {
        const rejected = partialSuccess?.rejectedSpans ?? partialSuccess?.rejectedLogRecords ??
          partialSuccess?.rejectedDataPoints ?? 0
        const lost = Number.isInteger(rejected) && rejected >= 0 && rejected <= size ? rejected : size
        return Effect.all([
          Metric.update(
            Metric.withAttributes(Metric.counter("platform_telemetry_exported_total", { incremental: true }), {
              signal
            }),
            size - lost
          ),
          Metric.update(
            Metric.withAttributes(Metric.counter("platform_telemetry_dropped_total", { incremental: true }), {
              signal
            }),
            lost
          )
        ], { discard: true })
      }),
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

  // Charge attempts before sending. A failing provider cannot spend the next minute's allowance. Each signal has its
  // own share, so a log storm cannot starve metrics or traces.
  const clock = yield* Clock.Clock
  const allowance = (signal: "logs" | "traces" | "metrics", share: number) => {
    const drops = Metric.withAttributes(Metric.counter("platform_telemetry_dropped_total", { incremental: true }), {
      signal
    })
    let minute = -1
    let remaining = 0
    return (count: number) => {
      const now = Math.floor(clock.currentTimeMillisUnsafe() / 60000)
      if (now !== minute) {
        minute = now
        remaining = share
      }
      const allowed = Math.min(remaining, count)
      remaining -= allowed
      if (allowed < count) drops.updateUnsafe(count - allowed, context)
      return allowed
    }
  }
  const shares = {
    logs: Math.ceil(perMinute * 0.4),
    traces: Math.ceil(perMinute * 0.4),
    metrics: Math.max(1000, Math.ceil(perMinute * 0.2))
  }

  const channel = (signal: "traces" | "logs") => {
    const reserve = allowance(signal, shares[signal])
    const items: Array<object> = []
    const drops = Metric.withAttributes(Metric.counter("platform_telemetry_dropped_total", { incremental: true }), {
      signal
    })
    const offer = (item: object) => {
      if (items.length >= batchSize) drops.updateUnsafe(1, context)
      else items.push(item)
    }

    const flush = Effect.suspend(() => {
      if (!items.length) return Effect.void

      const batch = items.splice(0, batchSize)
      batch.length = reserve(batch.length)
      if (!batch.length) return Effect.void
      const body = signal === "logs"
        ? { resourceLogs: [{ resource, scopeLogs: [{ scope, logRecords: batch }] }] }
        : { resourceSpans: [{ resource, scopeSpans: [{ scope, spans: batch }] }] }

      return send(signal, body, batch.length)
    })

    return { offer, flush }
  }

  const logs = channel("logs")
  const spans = channel("traces")
  const chargeMetric = allowance("metrics", shares.metrics)
  // The heartbeat proves the exporter is alive, so the budget never drops it.
  const reserveMetric = (count: number, name: string) =>
    name === "platform_heartbeat_timestamp_seconds" ? count : chargeMetric(count)
  const sampleHost = (yield* developmentHost) ? hostSampler() : Effect.void
  const metrics = Effect.gen(function*() {
    yield* sampleHost
    yield* Metric.update(
      Metric.gauge("platform_heartbeat_timestamp_seconds"),
      (yield* Clock.currentTimeMillis) / 1000
    )

    const points = yield* snapshot(started, reserveMetric)
    if (!points.count) return

    yield* send(
      "metrics",
      { resourceMetrics: [{ resource, scopeMetrics: [{ scope, metrics: points.metrics }] }] },
      points.count
    )
  })

  const flush = Effect.all([logs.flush, spans.flush, metrics], { concurrency: 3, discard: true })

  yield* Effect.addFinalizer(() => flush.pipe(Effect.interruptible, Effect.timeoutOption("2500 millis"), Effect.asVoid))

  for (const [work, delay] of [[logs.flush, flushMs], [spans.flush, flushMs], [metrics, metricsMs]] as const) {
    yield* Effect.forkScoped(Effect.sleep(delay).pipe(Effect.andThen(Effect.uninterruptible(work)), Effect.forever))
  }

  return { log: logs.offer, span: spans.offer }
})
