/**
 * Optional reporting for an authenticated application request.
 * @stability unstable
 * @since 0.0.1
 */
import type { Measurement, Operation } from "@envoyos/sdk/Telemetry"
import { Cause, Clock, Effect, Exit, Metric, Option } from "effect"

import { InstalledSession } from "./Installed.ts"

/**
 * Record elapsed time without capturing the input, result or error.
 * A missing installed session skips reporting. Report failures leave the application outcome intact.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const observe = (operation: typeof Operation.Type) => <A, E, R>(work: Effect.Effect<A, E, R>) =>
  Effect.gen(function*() {
    const session = yield* Effect.serviceOption(InstalledSession)

    if (Option.isNone(session)) return yield* work

    const start = yield* Clock.currentTimeNanos

    return yield* work.pipe(Effect.onExit((exit) => Effect.gen(function*() {
      const timing: typeof Measurement.Type = {
        durationMs: Math.min(86400000, Math.max(0, Number((yield* Clock.currentTimeNanos) - start) / 1e6)),
        outcome: Exit.isSuccess(exit) ? "Success" : Cause.hasInterruptsOnly(exit.cause) ? "Cancelled" : "Failed"
      }

      const reported = yield* session.value.invoke("telemetry.emit", operation, timing).pipe(
        Effect.interruptible,
        Effect.timeout("500 millis"),
        Effect.result
      )

      if (reported._tag === "Failure" || reported.success !== true) {
        yield* Metric.update(Metric.counter("application_telemetry_dropped_total", { incremental: true }), 1)
      }
    })))
  }).pipe(Effect.withSpan(operation))
