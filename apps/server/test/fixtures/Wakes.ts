import { PgClient } from "@effect/sql-pg/PgClient"
import { Effect, Queue } from "effect"
import { randomUUID } from "node:crypto"

/**
 * Runs `effect` and returns every `envoyos_work` payload its commits sent. NOTIFYs arrive in commit order, so a marker
 * sent afterwards closes the list without waiting for a timeout.
 */
export const wakes = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  Effect.scoped(Effect.gen(function*() {
    const client = yield* PgClient
    const hints = yield* client.listen("envoyos_work")
    const marker = randomUUID()

    yield* effect
    yield* client.notify("envoyos_work", marker)

    const payloads: Array<string> = []
    for (let hint = yield* Queue.take(hints); hint.payload !== marker; hint = yield* Queue.take(hints)) {
      payloads.push(hint.payload)
    }

    return payloads
  }))
