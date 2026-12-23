/**
 * Waits for a submitted installed run to end, outside any transaction. The database stays the source of truth: a
 * wake-up only shortens the wait before the next inspection.
 * @stability unstable
 * @since 0.0.1
 */
import { Wakeups } from "@envoyos/database/Wakeups"
import { Clock, Effect, Option, Queue } from "effect"

import { inspect } from "./Installed.ts"
import { terminal } from "./Schema.ts"

/**
 * A subscription to one app's `worker:<app>` NOTIFY, which a run sends when it ends.
 * @internal
 */
export interface Listener {
  readonly app: string
  readonly wakeups: Wakeups["Service"] | undefined
  readonly woken: Queue.Dequeue<string> | undefined
}

/**
 * Subscribes to the app's run outcomes for the current scope. Subscribe before the run exists, so an outcome that
 * lands between an inspection and the wait still wakes it. Without a `Wakeups` service the wait only polls.
 * @internal
 */
export const listen = Effect.fnUntraced(function*(app: string) {
  const wakeups = yield* Effect.serviceOption(Wakeups)
  if (Option.isNone(wakeups)) return { app, wakeups: undefined, woken: undefined } satisfies Listener

  return { app, wakeups: wakeups.value, woken: yield* wakeups.value.subscribe("worker:" + app) } satisfies Listener
})

/**
 * The states {@link settled} stops at by default: terminal, or cancelling.
 * @internal
 */
export const settledStates: ReadonlyArray<string> = [...terminal, "cancelling"]

/**
 * Inspects the owner's run until its status is one of `states`, by default terminal or cancelling, and returns that row. Between inspections it waits
 * for a wake-up, with a backoff from 300 ms: up to 30 seconds while LISTEN is connected, and 5 seconds while it is
 * down. `recheck` runs every 30 seconds, so a revoked caller stops waiting. Bound the wait with a timeout; this never
 * cancels the run.
 * @internal
 */
export const settled = Effect.fn("Await.settled")(function*<E = never, R = never>(
  listener: Listener,
  owner: string,
  run: string,
  recheck: Effect.Effect<void, E, R> = Effect.void as Effect.Effect<void, E, R>,
  states: ReadonlyArray<string> = settledStates
) {
  const { app, wakeups, woken } = listener
  let delay = 300
  let checked = yield* Clock.currentTimeMillis

  while (true) {
    const row = yield* inspect(app, owner, run)
    if (states.includes(row.status)) return row

    const now = yield* Clock.currentTimeMillis

    if (now - checked >= 30000) {
      yield* recheck
      checked = now
    }

    const listening = wakeups !== undefined && (yield* wakeups.listening)
    const wait = Math.min(delay, listening ? 30000 : 5000)

    if (woken && listening) {
      yield* Effect.timeoutOption(Queue.takeAll(woken), wait)
    } else {
      yield* Effect.sleep(wait)
    }

    delay = Math.min(delay * 2, 30000)
  }
})
