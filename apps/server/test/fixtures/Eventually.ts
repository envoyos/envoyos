import { assert } from "@effect/vitest"
import { Effect } from "effect"
import { TestClock } from "effect/testing"

/**
 * Repeats `check` until it succeeds with `true`, then returns. Work on a real PostgreSQL connection or another fiber
 * finishes in real time, so each retry waits on the live clock while the test clock stays where the test set it. Fails
 * the test after `attempts` checks, 20 ms apart.
 */
export const eventually = Effect.fnUntraced(function*<E, R>(
  check: Effect.Effect<boolean, E, R>,
  attempts = 250
) {
  for (let attempt = 0; attempt < attempts; attempt++) {
    if (yield* check) return

    yield* TestClock.withLive(Effect.sleep("20 millis"))
  }

  assert.fail("The condition did not hold after " + attempts + " checks")
})
