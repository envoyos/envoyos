/**
 * The scenario's preview as one layer: the world's store, the share host served in the page and the panel's
 * services. `install` hands the in-page fetch to Share's runtime, so the production atoms redeem, read and upload
 * through the served API, and nothing else in the app knows it runs in preview.
 * @stability unstable
 * @since 0.0.1
 */
import * as Endpoint from "@envoyos/client/Endpoint"
import * as Activation from "@envoyos/preview/Activation"
import * as PanelAtoms from "@envoyos/preview/PanelAtoms"
import * as Passkeys from "@envoyos/preview/Passkeys"
import type * as Settings from "@envoyos/preview/Settings"
import * as Store from "@envoyos/preview/Store"
import * as Transport from "@envoyos/preview/Transport"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Predicate from "effect/Predicate"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import type * as AtomRegistry from "effect/reactivity/AtomRegistry"
import * as Stream from "effect/Stream"

import { checkAtom, endedAtom } from "../features/share/atoms/access.ts"
import { redeemAtom } from "../features/share/atoms/redeem.ts"
import { shareTransportAtom } from "../features/share/atoms/shareRuntime.ts"
import { actions } from "./actions/share.ts"
import { castOf, type Scenario, scenarios } from "./cast.ts"
import { areas, ShareApi } from "./server/api.ts"
import { server } from "./server/server.ts"
import { linkOf, makeWorld, type World } from "./world/share.ts"

/**
 * The scenario's preview layer, over the storage the caller provides: session storage in the tab, memory in tests.
 * `now` fixes the time, for tests.
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const preview = (scenario: Scenario, options: { readonly now?: number | undefined } = {}) =>
  Layer.mergeAll(
    Transport.layer(ShareApi, server),
    // Share asks for no passkey; the panel's connection still expects an authenticator.
    Passkeys.layer({ origin: location.origin }),
    Activation.layer({ app: "share", scenario, scenarios })
  ).pipe(
    Layer.provideMerge(Store.layer({
      app: "share",
      scenario,
      world: (now) => makeWorld(castOf(scenario), now),
      actions,
      session: "recipient",
      now: options.now
    }))
  )

/**
 * The fragment the tab opens: the link the reviewer picked in the panel, none when they picked "No link", or the
 * scenario's first link.
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const fragmentOf = (scenario: Scenario, world: World, settings: Settings.Settings) => {
  const picked = settings.toggles.link

  if (picked === "none") return ""

  return picked ?? linkOf(world, castOf(scenario).opens)?.fragment ?? ""
}

// Production checks access every 30 seconds and when the tab regains focus. Preview checks as soon as the owner
// changes a link or a document, or a panel setting changes what the server answers, so the screen follows at once.
const recheckOnChange = Effect.fnUntraced(function*(registry: AtomRegistry.AtomRegistry) {
  const store = yield* Store.Store

  yield* Stream.fromPubSub(store.messages).pipe(
    Stream.filter((message) =>
      !Predicate.hasProperty(message, "resource") || message.resource === "link" || message.resource === "document"
    ),
    Stream.runForEach(() =>
      Effect.sync(() => {
        if (AsyncResult.isSuccess(registry.get(redeemAtom)) && !registry.get(endedAtom)) {
          registry.set(checkAtom, undefined)
        }
      })
    ),
    Effect.forkScoped
  )
})

/**
 * Point Share's runtime at the served API and keep the access check following the world for the life of the scope.
 * Returns the in-page fetch and the fragment the tab opens.
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const install = Effect.fnUntraced(function*(registry: AtomRegistry.AtomRegistry) {
  const { fetch } = yield* Transport.Transport
  const store = yield* Store.Store

  registry.set(shareTransportAtom, Endpoint.layerFetch(fetch))
  yield* recheckOnChange(registry)

  const fragment = fragmentOf(store.scenario as Scenario, yield* Store.read<World>(), yield* Store.settings)

  return { fetch, fragment }
})

/**
 * Capture the tab's preview for the panel.
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const connectPanel = PanelAtoms.connect({ areas, sessions: [{ value: "recipient", label: "Recipient" }] })
