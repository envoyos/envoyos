/**
 * Scheduler waits for durable database work. Notifications only shorten an idle wait.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Effect, Option, Queue } from "effect"

/** @internal */
export interface Polling {
  readonly maximum: number
  readonly wake: Queue.Dequeue<void>
}

/**
 * Only an explicit empty pass backs off. Preserve pacing after work and failures.
 * A hint received during a pass stays queued until the scheduler checks again.
 *
 * @category execution
 * @stability unstable
 * @since 0.0.1
 */
export const repeatPoll = Effect.fnUntraced(
  function*<R>(pass: Effect.Effect<unknown, never, R>, interval: number, polling?: Polling) {
    let delay = interval

    while (true) {
      const result = yield* pass

      if (!polling || result !== false) {
        delay = interval
        yield* Effect.sleep(interval)
        continue
      }

      const hint = yield* Queue.take(polling.wake).pipe(Effect.timeoutOption(delay))

      delay = Option.isSome(hint) ? interval : Math.min(delay * 2, Math.max(interval, polling.maximum))
    }
  }
)
