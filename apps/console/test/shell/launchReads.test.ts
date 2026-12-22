/** The shell's first reads come from the bootstrap. */
import { assert, it } from "@effect/vitest"
import * as Store from "@envoyos/preview/Store"
import * as Transport from "@envoyos/preview/Transport"
import { Effect, Layer } from "effect"
import { KeyValueStore } from "effect/persistence"
import { AsyncResult } from "effect/reactivity"

import { unreadAtom } from "../../src/features/activity/atoms/inbox.ts"
import { providersAtom } from "../../src/features/intelligence/atoms/providers.ts"
import { applicationsAtom } from "../../src/features/platform/atoms/applications.ts"
import { bind } from "../../src/lib/atomRegistry.ts"
import { serverLayer } from "../../src/preview/install.ts"
import type { World } from "../../src/preview/world/World.ts"

const shell = {
  unread: 2,
  providers: [],
  applications: [{ id: "alpha", name: "Alpha", host: "alpha.os.localhost", proxy: false, commands: [] }],
  installations: []
}

it.effect("answers the shell's first reads from the bootstrap and reads the endpoint on refresh", () =>
  Effect.gen(function*() {
    const transport = yield* Transport.Transport
    const { cast } = yield* Store.read<World>()
    const requests: Array<string> = []
    const fetch: typeof globalThis.fetch = (input, init) => {
      requests.push(new URL(input instanceof Request ? input.url : String(input)).pathname)
      return transport.fetch(input, init)
    }
    const { runtime } = bind(cast.owner.id, "preview", { _tag: "Preview", fetch }, shell)
    const { registry } = runtime
    registry.mount(providersAtom)
    registry.mount(applicationsAtom)

    assert.strictEqual(AsyncResult.getOrThrow(registry.get(unreadAtom)), 2)
    assert.deepStrictEqual(AsyncResult.getOrThrow(registry.get(applicationsAtom)).map((row) => row.id), ["alpha"])

    const refreshed = new Promise((resolve) =>
      registry.subscribe(unreadAtom, (result) => {
        if (AsyncResult.isSuccess(result) && !result.waiting) resolve(result.value)
      })
    )
    registry.refresh(unreadAtom)
    yield* Effect.promise(() => refreshed)

    // Only the refresh reached the server: the seeded mounts made no request.
    assert.deepStrictEqual(requests, ["/system/notifications/unread"])
    runtime.revoke()
  }).pipe(Effect.provide(serverLayer("household").pipe(Layer.provide(KeyValueStore.layerMemory)))))
