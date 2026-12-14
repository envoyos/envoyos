/**
 * One LISTEN connection per scheduler. The database remains the source of truth.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { PgClient } from "@effect/sql-pg/PgClient"
import { Effect, Queue, Schedule } from "effect"

/** @internal */
export const schedulerHints = Effect.fnUntraced(function*(maximum: number, enabled: boolean) {
  const client = yield* PgClient
  const queues = new Map<string, Queue.Queue<void>>()

  const register = Effect.fnUntraced(function*(name: string) {
    const wake = yield* Queue.dropping<void>(1)

    queues.set(name, wake)
    return { wake, maximum }
  })

  const hints = {
    events: yield* register("events"),
    automations: yield* register("automations"),
    workflows: yield* register("workflows"),
    agents: yield* register("agents"),
    notifications: yield* register("notifications"),
    webhooks: yield* register("webhooks"),
    sync: yield* register("sync")
  }

  // A listener must never reserve the only connection available to application queries.
  if (enabled && (yield* client.poolStats).max > 1) {
    yield* Effect.gen(function*() {
      const messages = yield* client.listen("envoyos_work")

      while (true) {
        const { payload } = yield* Queue.take(messages)
        const wake = queues.get(payload)

        if (wake) yield* Queue.offer(wake, undefined)
      }
    }).pipe(
      Effect.scoped,
      Effect.tapError(() => Effect.logWarning("Scheduler notifications unavailable. Polling until reconnect.")),
      Effect.retry(Schedule.spaced("30 seconds")),
      Effect.forkScoped
    )
  }

  return hints
})
