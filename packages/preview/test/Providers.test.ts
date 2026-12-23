/**
 * A preview server reaches another app only through its registered fake, and never through the network.
 */
import { afterEach, assert, beforeEach, it, vi } from "@effect/vitest"
import { previewOrigin } from "@envoyos/client/Connection"
import * as Endpoint from "@envoyos/client/Endpoint"
import { client, type Contract } from "@envoyos/sdk/Contracts"
import { Effect, Layer, Schema } from "effect"
import { HttpApi, HttpApiBuilder, HttpApiClient, HttpApiEndpoint, HttpApiGroup } from "effect/http-api"
import { KeyValueStore } from "effect/persistence"

import { layer as providers, provide, Providers, UnregisteredProvider } from "../src/Providers.ts"
import * as Store from "../src/Store.ts"
import { layer as transport, Transport } from "../src/Transport.ts"

const Alpha = {
  app: "alpha",
  operations: {
    create_note: {
      v1: {
        name: "create_note",
        version: 1,
        risk: "write",
        digest: "a".repeat(64),
        input: Schema.Struct({ title: Schema.String }),
        output: Schema.Struct({ id: Schema.String, title: Schema.String })
      }
    }
  }
} as const satisfies Contract

const Linked = Schema.Struct({ id: Schema.String, title: Schema.String })

const BetaApi = HttpApi.make("beta").add(
  HttpApiGroup.make("links").add(
    HttpApiEndpoint.post("create", "/links", { payload: Schema.Struct({ title: Schema.String }), success: Linked })
  )
)

// Beta's preview server creates the note in Alpha the way its real server would, through a typed client.
const server = HttpApiBuilder.layer(BetaApi).pipe(
  Layer.provide(
    HttpApiBuilder.group(
      BetaApi,
      "links",
      (handlers) =>
        handlers.handle("create", ({ payload }) =>
          Effect.gen(function*() {
            const alpha = client(Alpha, (yield* Providers).apps)
            const { output } = yield* alpha.create_note.v1.call(payload, { key: "link:" + payload.title })
            if (!output) return yield* Effect.die("The fake answers at once")

            return output
          }).pipe(Effect.orDie))
    )
  )
)

const fakes = providers([
  provide(Alpha, {
    name: "Alpha",
    operations: { create_note: { v1: ({ title }) => Effect.succeed({ id: "note-1", title }) } },
    items: [
      { kind: "note", id: "note-1", title: "Groceries", snippet: "Milk and eggs" },
      { kind: "note", id: "note-2", title: "Private", access: "none" }
    ],
    events: [1, 2, 3].map((n) => ({
      event: "00000000-0000-4000-8000-00000000000" + n,
      app: "alpha",
      topic: "note.updated",
      version: 1,
      resource: { kind: "note", id: "note-1", revision: n },
      fields: { title: "Groceries" },
      occurred: n
    }))
  })
])

const preview = transport(BetaApi, server).pipe(
  Layer.provideMerge(fakes),
  Layer.provideMerge(
    Store.layer({ app: "beta", scenario: "typical", world: () => ({}), actions: [], session: "owner", now: 0 })
  ),
  Layer.provide(KeyValueStore.layerMemory)
)

// The network guard: any request that leaves the page fails the test.
const network = vi.fn<typeof globalThis.fetch>(() => Promise.reject(new Error("The preview reached the network")))

beforeEach(() => {
  network.mockClear()
  vi.stubGlobal("fetch", network)
})

afterEach(() => vi.unstubAllGlobals())

it.effect("calls a fake provider from a preview server, with no network request", () =>
  Effect.gen(function*() {
    const { fetch } = yield* Transport
    const linked = yield* Effect.gen(function*() {
      const beta = yield* HttpApiClient.make(BetaApi, { baseUrl: previewOrigin })

      return yield* beta.links.create({ payload: { title: "Groceries" } })
    }).pipe(Effect.provide(Endpoint.layerFetch(fetch)))

    assert.deepStrictEqual(linked, { id: "note-1", title: "Groceries" })
    assert.strictEqual(network.mock.calls.length, 0)
  }).pipe(Effect.provide(preview)))

it.effect("resolves references, reads events and searches from the fake", () =>
  Effect.gen(function*() {
    const fake = yield* Providers

    const chips = yield* fake.resolve([
      { app: "alpha", kind: "note", id: "note-1" },
      { app: "alpha", kind: "note", id: "note-2" },
      { app: "alpha", kind: "note", id: "gone" }
    ])
    const first = yield* fake.events({ topics: [{ app: "alpha", topic: "note.updated", version: 1 }], limit: 2 })
    const rest = yield* fake.events({
      topics: [{ app: "alpha", topic: "note.updated", version: 1 }],
      after: first.next!
    })
    const hits = yield* fake.search({ query: "milk" })

    assert.deepStrictEqual(chips.map(({ state, title }) => [state, title]), [
      ["ok", "Groceries"],
      ["denied", undefined],
      ["missing", undefined]
    ])
    assert.strictEqual(chips[0]!.app.name, "Alpha")
    assert.deepStrictEqual([first.items.length, first.more, rest.items.length, rest.more], [2, true, 1, false])
    assert.deepStrictEqual(hits.items.map((hit) => hit.url), ["envoyos://alpha/note/note-1"])
    const unreadable = yield* Effect.flip(
      fake.events({ topics: [{ app: "alpha", topic: "note.updated", version: 1 }], after: "gone" })
    )
    assert.strictEqual(unreadable._tag === "ServiceError" ? unreadable.reason : unreadable._tag, "Invalid")
    assert.strictEqual(network.mock.calls.length, 0)
  }).pipe(Effect.provide(preview)))

it.effect("fails a call to an unregistered provider with a named error and no network request", () =>
  Effect.gen(function*() {
    const fake = yield* Providers

    const failures = [
      yield* Effect.flip(fake.apps.call("gamma", "create_note", 1, { title: "X" }, { key: "x" })),
      yield* Effect.flip(fake.resolve([{ app: "gamma", kind: "note", id: "1" }])),
      yield* Effect.flip(fake.events({ topics: [{ app: "gamma", topic: "note.updated", version: 1 }] })),
      yield* Effect.flip(fake.search({ query: "x", kinds: [{ app: "gamma", kind: "note" }] }))
    ]

    for (const failure of failures) {
      assert.instanceOf(failure, UnregisteredProvider)
      assert.strictEqual(failure.app, "gamma")
    }
    assert.strictEqual(network.mock.calls.length, 0)
  }).pipe(Effect.provide(preview)))

const Gamma = {
  app: "gamma",
  operations: {
    add_meal: {
      v1: {
        name: "add_meal",
        version: 1,
        risk: "write",
        digest: "b".repeat(64),
        input: Schema.Struct({ title: Schema.String }),
        output: Schema.Struct({ id: Schema.String })
      }
    },
    pay: {
      v1: {
        name: "pay",
        version: 1,
        risk: "write",
        approval: "always",
        digest: "c".repeat(64),
        input: Schema.Struct({ title: Schema.String }),
        output: Schema.Struct({ id: Schema.String })
      }
    }
  }
} as const satisfies Contract

const linked = (mode: "allow" | "ask" | "paused" | "revoked") =>
  providers([
    provide(Gamma, {
      operations: {
        add_meal: { v1: () => Effect.succeed({ id: "meal-1" }) },
        pay: { v1: () => Effect.succeed({ id: "payment-1" }) }
      }
    })
  ], {
    links: [{ provider: "gamma", operation: "add_meal", mode }, { provider: "gamma", operation: "pay", mode: "allow" }]
  })

const call = (name: string, key = "k") =>
  Effect.flatMap(Providers, (fake) => fake.apps.call("gamma", name, 1, { title: "Soup" }, { key }))

it.effect("refuses a call without a granted link, as Core does", () =>
  Effect.gen(function*() {
    for (const mode of ["paused", "revoked"] as const) {
      const error = yield* Effect.flip(call("add_meal").pipe(Effect.provide(linked(mode))))
      assert.strictEqual(error._tag === "ServiceError" ? error.reason : error._tag, "Denied")
    }

    const unlinked = providers([
      provide(Gamma, { operations: { add_meal: { v1: () => Effect.succeed({ id: "m" }) } } })
    ], {
      links: []
    })
    const error = yield* Effect.flip(call("add_meal").pipe(Effect.provide(unlinked)))
    assert.strictEqual(error._tag === "ServiceError" ? error.reason : error._tag, "Denied")

    assert.strictEqual((yield* call("add_meal").pipe(Effect.provide(linked("allow")))).status, "succeeded")
  }))

it.effect("holds a call for approval when the link asks or the operation always needs it", () =>
  Effect.gen(function*() {
    const fake = yield* Providers

    const asked = yield* call("add_meal")
    const again = yield* call("add_meal")
    const always = yield* call("pay", "p")

    assert.deepStrictEqual(
      [asked.status, asked.output, always.status],
      ["waiting_approval", undefined, "waiting_approval"]
    )
    assert.strictEqual(again.run, asked.run)
    assert.notStrictEqual(always.run, asked.run)
    assert.strictEqual((yield* fake.apps.inspect(asked)).status, "waiting_approval")
    assert.strictEqual((yield* fake.apps.cancel(asked)).status, "cancelled")
    assert.strictEqual((yield* fake.apps.inspect(asked)).status, "cancelled")
  }).pipe(Effect.provide(linked("ask"))))
