import { assert, it } from "@effect/vitest"
import { ConfigProvider, Deferred, Effect, Fiber, FileSystem, Layer, Schema } from "effect"
import { FetchHttpClient } from "effect/http"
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
    // The fetch boundary is a Promise, so the downloads wait on one too.
    let release = () => {}
    const released = new Promise<void>((resolve) => {
      release = resolve
    })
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

    const download = (() => {
      running++
      most = Math.max(most, running)
      if (running === 2) Deferred.doneUnsafe(full, Effect.void)

      return released.then(() => {
        running--
        return new Response("x")
      })
    }) as unknown as typeof globalThis.fetch

    const worker = yield* start(send).pipe(
      Effect.provide(FetchHttpClient.layer),
      Effect.provideService(FetchHttpClient.Fetch, download),
      Effect.provide(settings({ WORKER_CAPACITY: "2", WORKER_FILE: "/worker.json" })),
      Effect.forkChild
    )
    yield* Deferred.await(full)

    assert.strictEqual(claims, 2)

    release()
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

    const identity = ((input: RequestInfo | URL) => {
      const path = new URL(input instanceof Request ? input.url : String(input)).pathname
      if (path === "/identity/pair") {
        return Promise.resolve(Response.json({ id, code: "ABCD-ABCD-ABCD-ABCD", poll: "secret", pairUntil: 600000 }))
      }
      if (++polls === 1) return Promise.reject(new TypeError("connection reset"))

      return Promise.resolve(Response.json({ status: "approved", id, token: "t".repeat(43), expires: 900000 }))
    }) as typeof globalThis.fetch

    const files = FileSystem.layerNoop({
      exists: () => Effect.succeed(false),
      writeFileString: (_path, data) =>
        Effect.sync(() => {
          written.push(data)
        })
    })

    const pairing = yield* pair("photos", "studio").pipe(
      Effect.provide(Layer.mergeAll(FetchHttpClient.layer, files)),
      Effect.provideService(FetchHttpClient.Fetch, identity),
      Effect.provide(settings({ WORKER_FILE: "/worker.json" })),
      Effect.forkChild
    )
    while (pairing.pollUnsafe() === undefined) {
      yield* TestClock.adjust("1 second")
      yield* TestClock.withLive(Effect.sleep("1 millis"))
    }
    yield* Fiber.join(pairing)

    assert.strictEqual(polls, 2)
    assert.deepStrictEqual(written.map((data) => JSON.parse(data).token), ["t".repeat(43)])
  }))
