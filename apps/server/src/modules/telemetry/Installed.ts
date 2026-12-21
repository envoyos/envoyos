/**
 * Keep installed observations separate from server measurements and billing.
 * @stability unstable
 * @since 0.0.1
 */
import { Measurement, Operation } from "@envoyos/sdk/Telemetry"
import { Clock, Context, Effect, Layer, Metric, Ref, Schema } from "effect"

type Window = { readonly reset: number; readonly count: number }

/**
 * Per-installation submission counts for the current minute in this process.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class InstalledWindows extends Context.Service<InstalledWindows, Ref.Ref<ReadonlyMap<string, Window>>>()(
  "@envoyos/server/telemetry/InstalledWindows"
) {
  static readonly layer = Layer.effect(InstalledWindows, Ref.make<ReadonlyMap<string, Window>>(new Map()))
}

const admit = (windows: ReadonlyMap<string, Window>, installationId: string, now: number) => {
  const current = windows.get(installationId)
  const next = new Map(windows)

  if (!current || now >= current.reset) {
    for (const [key, value] of windows) {
      if (now >= value.reset) next.delete(key)
    }
  }

  const window = current && now < current.reset ? current : { reset: now + 60000, count: 0 }
  if (window.count >= 240) return [false, next] as const

  next.set(installationId, { reset: window.reset, count: window.count + 1 })
  return [true, next] as const
}

/**
 * Authorization has supplied the installation and slug. Reject extra fields before any log or metric write.
 * Each process admits up to 240 submissions per installation per minute.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const emitInstalled = Effect.fn("Installed.measure")(function*(
  installationId: string,
  app: string,
  operation: string,
  payload: unknown
) {
  if (!Schema.is(Operation)(operation)) return false

  const timing = yield* Schema.decodeUnknownEffect(Measurement, { onExcessProperty: "error" })(payload)
  const now = yield* Clock.currentTimeMillis
  const admitted = yield* Ref.modify(yield* InstalledWindows, (windows) => admit(windows, installationId, now))

  if (!admitted) {
    yield* Metric.update(
      Metric.withAttributes(Metric.counter("platform_telemetry_dropped_total", { incremental: true }), {
        signal: "application"
      }),
      1
    )
    return false
  }

  const labels = { operation, outcome: timing.outcome }
  const attributes = { ...labels, installationId, app, measuredMs: timing.durationMs }

  yield* Effect.annotateCurrentSpan(attributes)
  yield* Metric.update(
    Metric.withAttributes(
      Metric.histogram("platform_application_duration_ms", {
        boundaries: [1, 10, 50, 100, 250, 500, 1000, 5000, 30000, 60000]
      }),
      labels
    ),
    timing.durationMs
  )

  const log = timing.outcome === "Failed" ? Effect.logError : Effect.logInfo

  yield* log("application measurement").pipe(Effect.annotateLogs(attributes))

  return true
})
