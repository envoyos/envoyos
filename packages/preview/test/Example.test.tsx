/**
 * The example app run end to end through every preview piece.
 */
import { RegistryProvider } from "@effect/atom-react"
import { assert, it, vi } from "@effect/vitest"
import { apiConnectionAtom, previewOrigin } from "@envoyos/client/Connection"
import * as Endpoint from "@envoyos/client/Endpoint"
import { previewState } from "@envoyos/react-host/Preview"
import { liveSourceAtom } from "@envoyos/react/Live"
import { Deferred, Effect, Fiber, Layer, Stream } from "effect"
import { Base64Url } from "effect/encoding"
import { HttpApiClient } from "effect/http-api"
import { KeyValueStore } from "effect/persistence"
import { AtomRegistry } from "effect/reactivity"
import { renderToString } from "react-dom/server"

import * as Activation from "../src/Activation.ts"
import * as Network from "../src/Network.ts"
import * as PanelAtoms from "../src/PanelAtoms.ts"
import { previewAtom } from "../src/PanelAtoms.ts"
import * as Passkeys from "../src/Passkeys.ts"
import * as Settings from "../src/Settings.ts"
import * as Store from "../src/Store.ts"
import { ExampleApi } from "./example/api.ts"
import { scenarios } from "./example/cast.ts"
import { connect, preview } from "./example/install.ts"
import { NotesSection } from "./example/panel.tsx"

const now = Date.UTC(2026, 11, 22, 9)
const challenge = Base64Url.encode(new Uint8Array(32).fill(7))

// One storage for every load, as one tab keeps one session storage across reloads.
const tab = Effect.map(Layer.build(KeyValueStore.layerMemory), (context) => Layer.succeedContext(context))

const load = (storage: Layer.Layer<KeyValueStore.KeyValueStore>) =>
  Effect.provide(
    Layer.mergeAll(
      preview("typical", { now }),
      Activation.layer({ app: "example", scenario: "typical", scenarios })
    ).pipe(Layer.provideMerge(storage))
  )

const client = Effect.map(HttpApiClient.make(ExampleApi, { baseUrl: previewOrigin }), (api) => api.notes)

// What the app does with the registry `connect` filled: its own requests go out over the preview connection.
const overConnection = (registry: AtomRegistry.AtomRegistry) => {
  const connection = registry.get(apiConnectionAtom)
  if (connection?._tag !== "Preview") throw new Error("Expected a preview connection")

  return Effect.provide(Endpoint.layerFetch(connection.fetch))
}

it.effect("runs the example end to end: gate, transport, live, replay, network and passkeys", () =>
  Effect.gen(function*() {
    // Activation: the production gate turns preview on for a loopback tab.
    vi.stubGlobal("location", { hostname: "localhost", hash: "", search: "?preview=typical", pathname: "/" })
    vi.stubGlobal("sessionStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} })
    const scenario = previewState("example", scenarios)
    vi.unstubAllGlobals()
    assert.strictEqual(scenario, "typical")

    const storage = yield* tab

    yield* Effect.gen(function*() {
      const registry = AtomRegistry.make()
      yield* connect(registry)

      yield* Effect.gen(function*() {
        const notes = yield* client
        // Live: the app's own subscription, through the seam `connect` filled.
        const connected = yield* Deferred.make<void>()
        const hints = yield* registry.get(liveSourceAtom).subscribe({
          baseUrl: previewOrigin + "/system",
          app: "example",
          resource: "item",
          onStatus: (status) => {
            if (status === "connected") Deferred.doneUnsafe(connected, Effect.void)
          }
        }).pipe(Stream.take(2), Stream.runCollect, Effect.forkChild)
        yield* Deferred.await(connected)

        // Transport: a typed endpoint, and a write that reaches the stream.
        assert.deepStrictEqual((yield* notes.list({})).map((note) => note.title), ["Groceries", "Trip plan"])
        const created = yield* notes.create({ payload: { title: "Birthday" } })
        assert.deepStrictEqual(yield* Fiber.join(hints), [
          { refresh: true },
          { app: "example", resource: "item", id: created.id, name: "note.created", revision: 1 }
        ])

        // Network: the area answers with the endpoint's declared error, then recovers.
        yield* Store.configure((current) => Settings.setNetwork(current, "notes", "error"))
        assert.strictEqual((yield* Effect.flip(notes.list({})))._tag, "Unavailable")
        yield* Store.configure((current) => Settings.setNetwork(current, "notes", "normal"))

        // Passkeys: the software authenticator registers, then signs a ceremony that verifies.
        const passkeys = yield* Passkeys.Passkeys
        const registration = yield* passkeys.create({
          challenge,
          rp: { id: "localhost", name: "Example" },
          user: { id: Base64Url.encode(new Uint8Array([1])), name: "owner", displayName: "Owner" },
          pubKeyCredParams: [{ type: "public-key", alg: -7 }]
        })
        const assertion = yield* passkeys.get({ challenge, rpId: "localhost" })
        assert.isTrue(
          yield* Passkeys.verify({
            publicKey: registration.response.publicKey,
            assertion,
            challenge,
            origin: "http://localhost:5173",
            rpId: "localhost"
          })
        )

        // Panel: an app's own section reads the world from the store.
        const panel = yield* PanelAtoms.connect({
          areas: Network.areas(ExampleApi),
          sessions: [{ value: "owner", label: "Owner" }]
        })
        const html = renderToString(
          <RegistryProvider initialValues={[[previewAtom, panel]]}>
            <NotesSection />
          </RegistryProvider>
        )
        assert.include(html, "Birthday")
        assert.include(html, "Add a note")
      }).pipe(overConnection(registry))
    }).pipe(load(storage))

    // Replay: a reload rebuilds the world from the saved log, with the network back to normal.
    const titles = yield* Effect.gen(function*() {
      const registry = AtomRegistry.make()
      yield* connect(registry)

      return yield* Effect.flatMap(client, (notes) => notes.list()).pipe(
        Effect.map((listed) => listed.map((note) => note.title)),
        overConnection(registry)
      )
    }).pipe(load(storage))
    assert.deepStrictEqual(titles, ["Groceries", "Trip plan", "Birthday"])
  }))
