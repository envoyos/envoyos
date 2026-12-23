/** The "Owner, verify again" session refuses what production refuses without a recent sign-in. */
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

it.effect("a stale owner session checks for updates but must verify again to invite to Telegram", () =>
  Effect.gen(function*() {
    yield* Store.configure((settings) => ({ ...settings, session: "ownerStale" }))

    assert.strictEqual(yield* post("/system/installation", { action: "check" }), "200 ")
    assert.strictEqual(yield* post("/system/notifications/telegram", {}), "403 FreshSignInRequired")

    yield* Store.configure((settings) => ({ ...settings, session: "owner" }))

    assert.strictEqual((yield* post("/system/notifications/telegram", {})).slice(0, 3), "200")
  }).pipe(Effect.provide(serverLayer("household", now).pipe(Layer.provide(KeyValueStore.layerMemory)))))
