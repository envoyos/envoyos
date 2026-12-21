/**
 * Bounded defect reporting with private symbolication and a deadline for shutdown.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { errorType } from "@envoyos/protocol/BrowserTelemetry"
import {
  Cause,
  Clock,
  Config,
  Context,
  Effect,
  Fiber,
  Layer,
  Metric,
  Option,
  Queue,
  Result,
  Schema,
  Stream
} from "effect"

import type { Fault } from "./Envelope.ts"
import { resolveFrame, serverFrame } from "./Location.ts"
import { ReportError } from "./ReportError.ts"
import { transport } from "./Transport.ts"

const record = (status: "reported" | "rejected" | "dropped" | "unmapped", count = 1) =>
  Metric.update(
    Metric.withAttributes(Metric.counter("platform_error_reports_total", { incremental: true }), { status }),
    count
  )

const make = Effect.fnUntraced(function*(revision: string) {
  const deliver = yield* transport(revision)

  // Only a running reporter can distinguish zero reports from missing coverage.
  yield* record("reported", 0)

  const maps = yield* Config.String("ERROR_MAPS").pipe(Config.withDefault("dist/telemetry-maps"))
  const queue = yield* Queue.dropping<{ fault: Fault; now: number }, Cause.Done>(32)

  const worker = yield* Stream.fromQueue(queue).pipe(
    Stream.runForEach(Effect.fnUntraced(function*({ fault, now }) {
      let frame = fault.frame

      if (fault.platform === "browser" && frame) {
        frame = yield* resolveFrame(maps, revision, fault.app, frame).pipe(
          Effect.catch(() => Effect.succeed(undefined))
        )

        if (!frame) yield* record("unmapped")
      }

      const accepted = yield* deliver({ ...fault, frame }, now)

      yield* record(accepted ? "reported" : "rejected")
    })),
    Effect.forkScoped
  )

  yield* Effect.addFinalizer(() => Effect.gen(function*() {
    yield* Queue.end(queue)
    yield* Fiber.await(worker).pipe(Effect.interruptible, Effect.timeoutOption("2 seconds"))
  }))

  const counts = new Map<string, number>()
  let reset = 0
  let total = 0

  const capture = Effect.fnUntraced(function*(fault: Fault) {
    const now = yield* Clock.currentTimeMillis

    if (now >= reset) {
      reset = now + 60000
      total = 0
      counts.clear()
    }

    const key = [fault.app, fault.platform, fault.type, fault.frame?.file, fault.frame?.line].join(":")
    const count = counts.get(key) ?? 0

    if (total >= 60 || count >= 5) return yield* record("dropped")

    total++
    counts.set(key, count + 1)

    if (!(yield* Queue.offer(queue, { fault, now }))) yield* record("dropped")
  })

  return { capture }
})

/**
 * Use the same bounded queue and source mapping policy for every reporter.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class ErrorReporter extends Context.Service<ErrorReporter, Effect.Success<ReturnType<typeof make>>>()(
  "@envoyos/telemetry/ErrorReporter"
) {
  static layer = (revision: string) => Layer.effect(ErrorReporter, make(revision))
}

const isKnown = Schema.is(errorType)

/**
 * Report one defect per unhandled cause. Expected errors and cancellations carry no exception payload.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const reportCause = Effect.fnUntraced(function*(cause: Cause.Cause<unknown>, app = "system") {
  const defect = Cause.findDefect(cause)

  if (Result.isFailure(defect)) return

  const reporter = yield* Effect.serviceOption(ErrorReporter)

  if (Option.isNone(reporter)) return

  const trace = yield* Effect.option(Effect.currentSpan)
  const error = defect.success

  // A thrown value can itself have a throwing getter. Keep error handling total.
  const details = yield* Effect.try({
    try: () => ({
      type: error instanceof Error && isKnown(error.name) ? error.name : "Error" as const,
      frame: serverFrame(error)
    }),
    catch: () => new ReportError({ reason: "Inspection" })
  }).pipe(Effect.orElseSucceed(() => ({ type: "Error" as const })))

  yield* reporter.value.capture({
    ...details,
    platform: "server",
    app,
    trace: Option.isSome(trace) ? { traceId: trace.value.traceId, spanId: trace.value.spanId } : undefined
  })
})
