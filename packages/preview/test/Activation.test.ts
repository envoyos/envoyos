/**
 * When a tab enters, keeps and leaves preview mode.
 */
import { afterEach, assert, it, vi } from "@effect/vitest"
import { previewState } from "@envoyos/react-host/Preview"
import { Context, Effect, Layer } from "effect"
import { KeyValueStore } from "effect/persistence"

import * as Activation from "../src/Activation.ts"
import * as Store from "../src/Store.ts"

const scenarios = { typical: "Typical household", empty: "Fresh install" }

// The gate reads the page's address and the tab's session storage; a test supplies both.
const visit = (href: string, stored: Record<string, string> = {}) => {
  const storage = new Map(Object.entries(stored))
  const url = new URL(href)

  vi.stubGlobal("location", { hostname: url.hostname, hash: url.hash, search: url.search, pathname: url.pathname })
  vi.stubGlobal("sessionStorage", {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
    removeItem: (key: string) => storage.delete(key)
  })

  return storage
}

afterEach(() => {
  vi.unstubAllGlobals()
})

it("turns preview on for the tab and keeps the scenario across reloads", () => {
  const storage = visit("http://localhost:5173/?preview=empty")
  assert.strictEqual(previewState("example", scenarios), "empty")

  visit("http://localhost:5173/", Object.fromEntries(storage))
  assert.strictEqual(previewState("example", scenarios), "empty")
})

it("turns preview off with ?preview=off and forgets the scenario", () => {
  const storage = visit("http://localhost:5173/?preview=off", { "workspace:preview:example": "empty" })

  assert.isNull(previewState("example", scenarios))
  assert.isFalse(storage.has("workspace:preview:example"))
})

it("never turns preview on outside loopback", () => {
  visit("https://console.example.com/?preview=typical")

  assert.isNull(previewState("example", scenarios))
})

it.effect("starts a switched scenario fresh and loads it", () =>
  Effect.gen(function*() {
    const visited: Array<string> = []
    const storage = Context.get(yield* Layer.build(KeyValueStore.layerMemory), KeyValueStore.KeyValueStore)
    const prefix = Store.storagePrefix("example")
    yield* storage.set(prefix + "empty:actions", "[]")
    yield* storage.set(prefix + "typical:actions", "[]")

    yield* Activation.switchTo("empty").pipe(
      Effect.provide(Activation.layer({ app: "example", scenario: "typical", scenarios })),
      Effect.provideService(KeyValueStore.KeyValueStore, storage),
      Effect.provideService(Activation.Navigate, (href) => Effect.sync(() => visited.push(href)))
    )

    assert.deepStrictEqual(visited, ["?preview=empty"])
    assert.isFalse(yield* storage.has(prefix + "empty:actions"))
    assert.isTrue(yield* storage.has(prefix + "typical:actions"))
  }))

it.effect("leaves preview through ?preview=off", () =>
  Effect.gen(function*() {
    const visited: Array<string> = []

    yield* Activation.leave.pipe(
      Effect.provideService(Activation.Navigate, (href) => Effect.sync(() => visited.push(href)))
    )

    assert.deepStrictEqual(visited, ["?preview=off"])
  }))
