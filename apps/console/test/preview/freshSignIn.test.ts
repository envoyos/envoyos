/** The "Stale owner" session refuses what production refuses without a recent sign-in. */
import { assert, it } from "@effect/vitest"
import { previewOrigin } from "@envoyos/client/Connection"
import * as Store from "@envoyos/preview/Store"
import { Transport } from "@envoyos/preview/Transport"
import { Effect, Layer } from "effect"
import { KeyValueStore } from "effect/persistence"

import { serverLayer } from "../../src/preview/install.ts"

const now = Date.UTC(2026, 11, 22, 9)

const post = Effect.fnUntraced(function*(path: string, body: unknown) {
  const { fetch } = yield* Transport
  const response = yield* Effect.promise(() =>
    fetch(previewOrigin + path, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body)
    })
  )
  const text = yield* Effect.promise(() => response.text())

  return response.status + " " + (text.includes("FreshSignInRequired") ? "FreshSignInRequired" : "")
})

it.effect("a stale owner session changes channels but must confirm before an app's data is erased", () =>
  Effect.gen(function*() {
    const erase = post("/system/application-host", {
      action: "purge",
      id: "00000101-0000-4000-8000-000000000001",
      slug: "unknown",
      revision: 1,
      confirm: "unknown"
    })
    yield* Store.configure((settings) => ({ ...settings, session: "ownerStale" }))

    assert.strictEqual(yield* post("/system/notifications/telegram", {}), "200 ")
    assert.strictEqual(yield* erase, "403 FreshSignInRequired")

    assert.strictEqual(yield* post("/system/confirm", { password: "short" }), "400 ")
    assert.strictEqual(yield* erase, "403 FreshSignInRequired")
    assert.strictEqual(yield* post("/system/confirm", { password: "a long password" }), "200 ")
    assert.notStrictEqual(yield* erase, "403 FreshSignInRequired")
  }).pipe(Effect.provide(serverLayer("household", now).pipe(Layer.provide(KeyValueStore.layerMemory)))))
