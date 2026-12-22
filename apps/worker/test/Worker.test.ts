/**
 * Tests the worker's attempt capacity and pairing retry.
 */
import { assert, it } from "@effect/vitest"
import { ConfigProvider, Deferred, Effect, Fiber, FileSystem, Layer, Schema } from "effect"
import { HttpClient, HttpClientError, HttpClientResponse } from "effect/http"
import { TestClock } from "effect/testing"
import { randomUUID } from "node:crypto"

import { WorkerConfig } from "../src/config/WorkerConfig.ts"
import { start } from "../src/Execution.ts"
import type { Send } from "../src/Pairing.ts"
import { pair } from "../src/Pairing.ts"

const settings = (values: Record<string, string>) =>
  WorkerConfig.layer.pipe(
    Layer.provide(ConfigProvider.layer(ConfigProvider.fromUnknown({ OS_DOMAIN: "example.org", ...values })))
  )

it.effect("runs at most WORKER_CAPACITY attempts when the server hands out more", () =>
  Effect.gen(function*() {
    const released = yield* Deferred.make<void>()
    let claims = 0
    let running = 0
    let most = 0
    const full = yield* Deferred.make<void>()
    const exhausted = yield* Deferred.make<void>()

    // The server would hand out capacity + 2 attempts if the worker kept asking.
    const send = ((action: string, payload: unknown, schema: Schema.Top) => {
      const reply = action === "heartbeat"
        ? { id: randomUUID(), capacity: 2, draining: false }
        : action === "claim"
        ? ++claims <= 4
          ? { run: randomUUID(), generation: 1, job: "image.checksum", bytes: 1, url: "https://storage.example.org/" }
          : null
        : { run: (payload as { run: string }).run }

      if (action === "claim" && claims === 5) Deferred.doneUnsafe(exhausted, Effect.void)

      return Schema.decodeUnknownEffect(schema as Schema.Codec<unknown>)(reply).pipe(Effect.orDie)
    }) as Send

    const download = HttpClient.make((request) =>
      Effect.gen(function*() {
        running++
        most = Math.max(most, running)
        if (running === 2) yield* Deferred.succeed(full, undefined)

        yield* Deferred.await(released)
        running--

        return HttpClientResponse.fromWeb(request, new Response("x"))
      })
    )

    const worker = yield* start(send).pipe(
      Effect.provideService(HttpClient.HttpClient, download),
      Effect.provide(settings({ WORKER_CAPACITY: "2", WORKER_FILE: "/worker.json" })),
      Effect.forkChild
    )
    yield* Deferred.await(full)

    assert.strictEqual(claims, 2)

    yield* Deferred.succeed(released, undefined)
    yield* Deferred.await(exhausted)
    yield* Fiber.interrupt(worker)

    assert.strictEqual(most, 2)
    assert.isAbove(claims, 2)
  }))

it.effect("pairs after a poll fails once in transport", () =>
  Effect.gen(function*() {
    const id = randomUUID()
    const written: Array<string> = []
    let polls = 0

    const identity = HttpClient.make((request, url) => {
      if (url.pathname === "/identity/pair") {
        return Effect.succeed(HttpClientResponse.fromWeb(
          request,
          Response.json({ id, code: "ABCD-ABCD-ABCD-ABCD", poll: "secret", pairUntil: 600000 })
        ))
      }
      if (++polls === 1) {
        return Effect.fail(
          new HttpClientError.HttpClientError({
            reason: new HttpClientError.TransportError({ request, description: "connection reset" })
          })
        )
      }

      return Effect.succeed(HttpClientResponse.fromWeb(
        request,
        Response.json({ status: "approved", id, token: "t".repeat(43), expires: 900000 })
      ))
    })

    const files = FileSystem.layerNoop({
      exists: () => Effect.succeed(false),
      writeFileString: (_path, data) =>
        Effect.sync(() => {
          written.push(data)
        })
    })

    const pairing = yield* pair("photos", "studio").pipe(
      Effect.provide(files),
      Effect.provideService(HttpClient.HttpClient, identity),
      Effect.provide(settings({ WORKER_FILE: "/worker.json" })),
      Effect.forkChild
    )
    while (pairing.pollUnsafe() === undefined) {
      yield* TestClock.adjust("1 second")
    }
    yield* Fiber.join(pairing)

    assert.strictEqual(polls, 2)
    assert.deepStrictEqual(written.map((data) => JSON.parse(data).token), ["t".repeat(43)])
  }))
