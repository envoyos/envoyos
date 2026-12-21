/**
 * Optional reporting for an authenticated application request.
 * @stability unstable
 * @since 0.0.1
 */
import type { Operation } from "@envoyos/sdk/Telemetry"
import { Cause, Clock, Effect, Exit, Option } from "effect"

import { InstalledSession } from "./Installed.ts"

/**
 * Record elapsed time without capturing the input, result or error.
 * A missing installed session skips reporting. The measurement goes to the process's telemetry buffer, which reports
 * to Core in the background, so the work's result never waits for Core. A full buffer or a failed report increments
 * `application_telemetry_dropped_total`.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const observe = (operation: typeof Operation.Type) => <A, E, R>(work: Effect.Effect<A, E, R>) =>
  Effect.gen(function*() {
    const session = yield* Effect.serviceOption(InstalledSession)

    if (Option.isNone(session) || !session.value.report) return yield* work

    const report = session.value.report
    const start = yield* Clock.currentTimeNanos

    return yield* work.pipe(Effect.onExit((exit) =>
      Effect.gen(function*() {
        yield* report({
          operation,
          durationMs: Math.min(86400000, Math.max(0, Number((yield* Clock.currentTimeNanos) - start) / 1e6)),
          outcome: Exit.isSuccess(exit) ? "Success" : Cause.hasInterruptsOnly(exit.cause) ? "Cancelled" : "Failed"
        })
      })
    ))
  }).pipe(Effect.withSpan(operation))
