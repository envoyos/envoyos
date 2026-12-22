/**
 * An open live stream emits only the refreshes the server sends.
 */
import { assert, it, vi } from "@effect/vitest"
import { Effect, Fiber, Stream } from "effect"
import { FetchHttpClient } from "effect/http"
import { TestClock } from "effect/testing"

import { subscribe } from "../src/Live.ts"

it.effect("an open stream emits only the refreshes the server sends", () =>
  Effect.gen(function*() {
    const received: Array<unknown> = []
    const sources: Array<Source> = []
    class Source {
      static OPEN = 1
      static CLOSED = 2
      readyState = 1
      onopen?: () => void
      onmessage?: (event: { readonly data: string }) => void
      constructor() {
        sources.push(this)
      }
      close() {}
    }
    vi.stubGlobal("window", new EventTarget())
    vi.stubGlobal("EventSource", Source)

    try {
      const stream = yield* subscribe({ app: "journal", baseUrl: "https://api.example.org/journal" }).pipe(
        Stream.runForEach((message) => Effect.sync(() => received.push(message))),
        Effect.provide(FetchHttpClient.layer),
        Effect.forkChild
      )
      yield* Effect.yieldNow

      assert.strictEqual(sources.length, 1)
      sources[0]!.onopen?.()
      sources[0]!.onmessage?.({ data: JSON.stringify({ refresh: true }) })

      yield* TestClock.adjust("5 minutes")

      assert.deepStrictEqual(received, [{ refresh: true }])
      assert.strictEqual(sources.length, 1)
      assert.isUndefined(stream.pollUnsafe())

      yield* Fiber.interrupt(stream)
    } finally {
      vi.unstubAllGlobals()
    }
  }))
