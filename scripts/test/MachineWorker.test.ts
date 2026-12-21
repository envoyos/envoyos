import { assert, it } from "@effect/vitest"
import { Deferred, Effect, Fiber } from "effect"
import { HttpClient, HttpClientResponse } from "effect/http"
import { TestClock } from "effect/testing"
import { randomUUID } from "node:crypto"

import { WorkerConfig } from "../../apps/worker/src/config/WorkerConfig.ts"
import { start } from "../../apps/worker/src/Execution.ts"
import type { Send } from "../../apps/worker/src/Pairing.ts"
import { WorkerError } from "../../apps/worker/src/Transport.ts"

it.effect("keeps a machine attempt through one missed progress update while the lease is confirmed", () =>
  Effect.gen(function*() {
    const run = randomUUID()
    const image = new TextEncoder().encode("image")
    const completed = yield* Deferred.make<void>()
    const actions: Array<string> = []
    let claims = 0
    let updates = 0

    const send = ((action: string) => {
      actions.push(action)
      if (action === "heartbeat") return Effect.succeed({ id: randomUUID(), capacity: 1, draining: false })
      if (action === "claim") {
        return claims++ === 0
          ? Effect.succeed({
            run,
            generation: 1,
            job: "image.checksum",
            bytes: image.length,
            url: "https://files.test/a"
          })
          : Effect.never
      }
      if (action === "progress" && updates++ === 0) return Effect.fail(new WorkerError({ reason: "Unavailable" }))
      if (action === "complete") return Deferred.succeed(completed, undefined).pipe(Effect.as({ run }))

      return Effect.succeed({ run })
    }) as unknown as Send

    // The image arrives after the first progress update fails and the second one confirms the lease.
    const client = HttpClient.make((request) =>
      Effect.sleep("40 seconds").pipe(Effect.as(HttpClientResponse.fromWeb(request, new Response(image))))
    )
    const worker = yield* start(send).pipe(
      Effect.provideService(HttpClient.HttpClient, client),
      Effect.provideService(WorkerConfig, {
        domain: "example.org",
        port: 443,
        home: "",
        file: "/worker.json",
        capacity: 1
      }),
      Effect.forkChild
    )

    while (!(yield* Deferred.isDone(completed)) && !actions.includes("fail")) {
      yield* TestClock.adjust("1 second")
      yield* TestClock.withLive(Effect.sleep("1 millis"))
    }
    yield* Fiber.interrupt(worker)

    assert.strictEqual(updates, 2)
    assert.notInclude(actions, "fail")
  }))
