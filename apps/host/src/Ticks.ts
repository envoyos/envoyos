/**
 * Long-running host loops. One failed or crashed tick is logged and the next one runs, so a bad state file cannot stop
 * the update channel or the request queue.
 * @stability unstable
 * @since 0.0.1
 */
import { Cause, type Duration, Effect, Schedule } from "effect"

/**
 * Run `tick` every `spaced`, forever. A failure or defect is logged with its cause and the loop waits `pause` before
 * the next tick. Only interruption ends the loop.
 * @internal
 */
export const keepTicking = <E, R>(
  tick: Effect.Effect<unknown, E, R>,
  options: { readonly spaced: Duration.Input; readonly pause?: Duration.Input | undefined }
) =>
  tick.pipe(
    Effect.catchCause((cause) =>
      Cause.hasInterruptsOnly(cause)
        ? Effect.failCause(cause)
        : Effect.logError("Host tick failed", cause).pipe(Effect.andThen(Effect.sleep(options.pause ?? 0)))
    ),
    Effect.repeat(Schedule.spaced(options.spaced))
  )
