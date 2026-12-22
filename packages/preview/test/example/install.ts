/**
 * The scenario's preview, as one layer: store, transport and authenticator over session storage. An app's
 * `preview/install.ts` builds this layer once, then hands its pieces to the app's registry (see `connect`).
 */
import { apiConnectionAtom } from "@envoyos/client/Connection"
import { liveSourceAtom } from "@envoyos/react/Live"
import { Effect, Layer } from "effect"
import { KeyValueStore } from "effect/persistence"
import type { AtomRegistry } from "effect/reactivity"

import * as Live from "../../src/Live.ts"
import * as Passkeys from "../../src/Passkeys.ts"
import * as Store from "../../src/Store.ts"
import * as Transport from "../../src/Transport.ts"
import { actions } from "./actions.ts"
import { ExampleApi } from "./api.ts"
import { castOf, type Scenario } from "./cast.ts"
import { server } from "./server.ts"
import { makeWorld } from "./world.ts"

export const preview = (scenario: Scenario, options: { readonly now?: number } = {}) =>
  Layer.mergeAll(
    Transport.layer(ExampleApi, server),
    Passkeys.layer({ origin: "http://localhost:5173", delay: 0 })
  ).pipe(
    Layer.provideMerge(
      Store.layer({
        app: "example",
        scenario,
        world: (now) => makeWorld(castOf(scenario), now),
        actions,
        session: "owner",
        liveApp: "example",
        now: options.now
      })
    )
  )

/** In the browser: `KeyValueStore.layerStorage(() => sessionStorage)`. Tests pass `layerMemory`. */
export const sessionStorage = KeyValueStore.layerStorage(() => globalThis.sessionStorage)

/** Give the app's registry the preview transport and live stream. Nothing else changes in the app. */
export const connect = Effect.fnUntraced(function*(registry: AtomRegistry.AtomRegistry) {
  const { fetch } = yield* Transport.Transport

  registry.set(apiConnectionAtom, { _tag: "Preview", fetch })
  registry.set(liveSourceAtom, yield* Live.source)
})
