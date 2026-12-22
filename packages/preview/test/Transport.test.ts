/**
 * The preview transport serves the world and simulates each network condition.
 */
import { assert, it } from "@effect/vitest"
import { previewOrigin } from "@envoyos/client/Connection"
import * as Endpoint from "@envoyos/client/Endpoint"
import { Duration, Effect, Fiber, Layer } from "effect"
import { HttpApiClient } from "effect/http-api"
import { KeyValueStore } from "effect/persistence"
import { TestClock } from "effect/testing"

import { slowDelay } from "../src/Network.ts"
import * as Settings from "../src/Settings.ts"
import * as Store from "../src/Store.ts"
import { Transport, Unsimulated } from "../src/Transport.ts"
import { ExampleApi } from "./example/api.ts"
import { preview } from "./example/install.ts"

const client = Effect.map(HttpApiClient.make(ExampleApi, { baseUrl: previewOrigin }), (api) => api.notes)

type Notes = Effect.Success<typeof client>

const served = Effect.fnUntraced(
  function*<A, E, R>(test: (notes: Notes) => Effect.Effect<A, E, R>) {
    const { fetch } = yield* Transport

    return yield* Effect.flatMap(client, test).pipe(Effect.provide(Endpoint.layerFetch(fetch)))
  },
  Effect.provide(preview("typical", { now: 0 }).pipe(Layer.provide(KeyValueStore.layerMemory)))
)

const mode = (value: Settings.NetworkMode) => Store.configure((current) => Settings.setNetwork(current, "notes", value))

it.effect("serves a typed endpoint from the world and applies writes to it", () =>
  served((notes) => Effect.gen(function*() {
    const created = yield* notes.create({ payload: { title: "Birthday" } })
    const listed = yield* notes.list({})

    assert.strictEqual(created.title, "Birthday")
    assert.deepStrictEqual(listed.map((note) => note.id), ["note-1", "note-2", "note-3"])
  })))

it.effect("answers an error area with the endpoint's declared Unavailable", () =>
  served((notes) => Effect.gen(function*() {
    yield* mode("error")

    const error = yield* Effect.flip(notes.list({}))

    assert.strictEqual(error._tag, "Unavailable")
  })))

it.effect("answers a denied area with the endpoint's declared Forbidden", () =>
  served((notes) => Effect.gen(function*() {
    yield* mode("denied")

    const error = yield* Effect.flip(notes.read({ params: { id: "note-1" } }))

    assert.strictEqual(error._tag, "Forbidden")
  })))

it.effect("rejects an offline area's fetch like a lost connection", () =>
  served(() => Effect.gen(function*() {
    const { fetch } = yield* Transport
    yield* mode("offline")

    const rejection = yield* Effect.flip(Effect.tryPromise(() => fetch("http://preview.invalid/notes")))

    assert.instanceOf(rejection.cause, TypeError)
    assert.strictEqual((rejection.cause as TypeError).message, "Failed to fetch")
  })))

it.live("holds a loading area's request until the caller aborts it", () =>
  served(() => Effect.gen(function*() {
    const { fetch } = yield* Transport
    yield* mode("loading")
    const abort = new AbortController()

    const request = yield* Effect.forkChild(
      Effect.tryPromise(() => fetch("http://preview.invalid/notes", { signal: abort.signal }))
    )
    yield* Effect.sleep("100 millis")
    const pending = request.pollUnsafe() === undefined
    abort.abort()

    assert.isTrue(pending)
    assert.strictEqual((yield* Fiber.await(request))._tag, "Failure")
  })))

it.effect("answers a slow area after the slow delay", () =>
  served((notes) => Effect.gen(function*() {
    yield* mode("slow")

    const request = yield* Effect.forkChild(notes.list({}))
    // The request crosses fetch's promises before the server starts its delay.
    yield* TestClock.withLive(Effect.sleep("20 millis"))
    yield* TestClock.adjust(Duration.subtract(slowDelay, Duration.millis(1)))
    const early = request.pollUnsafe()
    yield* TestClock.adjust(Duration.millis(1))
    const listed = yield* Fiber.join(request)

    assert.isUndefined(early)
    assert.strictEqual(listed.length, 2)
  })))

it.effect("records a request to an endpoint the world does not simulate", () =>
  served((notes) => Effect.gen(function*() {
    const transport = yield* Transport

    const error = yield* Effect.flip(notes.export({}))
    const hits = yield* transport.unsimulated

    assert.strictEqual(error._tag, "HttpClientError")
    assert.deepStrictEqual(hits, [new Unsimulated({ group: "notes", endpoint: "export" })])
  })))
