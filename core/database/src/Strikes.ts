/**
 * Row isolation for scheduler passes. A pass handles each row on its own, so one row that keeps failing cannot roll
 * back or stop its batch, and a row that fails pass after pass is set aside instead of retried forever.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Effect } from "effect"

/**
 * Consecutive failures per row key, kept in memory by one task. The scheduler runs a task once at a time, so a task
 * owns its `Strikes` without locking. A restart forgets the counts, which only delays a quarantine.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Strikes {
  readonly limit: number
  readonly counts: Map<string, number>
}

/**
 * Creates empty counts that quarantine a row after `limit` consecutive failures.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const make = (limit: number): Strikes => ({ limit, counts: new Map() })

/**
 * Runs `handle` for each key in turn. A failure, defects included, is logged under `message` with its cause and the
 * `runId`, and skips only that key. The `limit`th consecutive failure of one key runs `quarantine` for it, whose own
 * failure is logged too. A success clears the count, and so does a pass whose batch no longer names the key. Returns
 * how many keys failed.
 *
 * @stability unstable
 * @category execution
 * @since 0.0.1
 */
export const each = <Key extends string, E, R, QE, QR>(
  strikes: Strikes,
  message: string,
  keys: ReadonlyArray<Key>,
  handle: (key: Key) => Effect.Effect<unknown, E, R>,
  quarantine: (key: Key) => Effect.Effect<unknown, QE, QR>
): Effect.Effect<number, never, R | QR> =>
  Effect.gen(function*() {
    for (const key of strikes.counts.keys()) {
      if (!keys.includes(key as Key)) strikes.counts.delete(key)
    }

    let failed = 0

    for (const key of keys) {
      yield* handle(key).pipe(
        Effect.matchCauseEffect({
          onSuccess: () => Effect.sync(() => strikes.counts.delete(key)),
          onFailure: Effect.fnUntraced(function*(cause) {
            const attempt = (strikes.counts.get(key) ?? 0) + 1

            failed++
            yield* Effect.logWarning(message, cause).pipe(Effect.annotateLogs({ runId: key, attempt }))

            if (attempt < strikes.limit) {
              strikes.counts.set(key, attempt)
              return
            }

            strikes.counts.delete(key)
            yield* quarantine(key).pipe(
              Effect.catchCause((reason) =>
                Effect.logError(message, reason).pipe(Effect.annotateLogs({ runId: key, attempt }))
              )
            )
          })
        })
      )
    }

    return failed
  })
