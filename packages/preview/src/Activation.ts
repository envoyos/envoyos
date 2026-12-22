/**
 * Which scenario this tab previews, and how to switch it. The gate itself is `previewState` from
 * `@envoyos/react-host/Preview`: the production entry runs it before anything loads, so it stays outside this
 * package. It turns preview on with `?preview=<scenario>`, off with `?preview=off`, keeps the choice in session
 * storage and allows loopback hosts only. This module serves the panel once preview is on.
 * @stability unstable
 * @since 0.0.1
 */
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as KeyValueStore from "effect/persistence/KeyValueStore"

import { storagePrefix } from "./Store.ts"

/**
 * The previewed app, its scenario and every scenario's label, in the order the panel lists them.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Shape {
  readonly app: string
  readonly scenario: string
  readonly scenarios: Readonly<Record<string, string>>
}

/**
 * The tab's activation.
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class Activation extends Context.Service<Activation, Shape>()("@envoyos/preview/Activation") {}

/**
 * Provide the activation `previewState` chose.
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const layer = (shape: Shape): Layer.Layer<Activation> => Layer.succeed(Activation, shape)

/**
 * How the tab moves to another address. The browser loads it; tests record it.
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export const Navigate = Context.Reference<(href: string) => Effect.Effect<void>>(
  "@envoyos/preview/Activation/Navigate",
  { defaultValue: () => (href) => Effect.sync(() => location.assign(href)) }
)

/**
 * Start `scenario` fresh: forget its saved actions and settings, then load the current page with
 * `?preview=<scenario>`, which the gate keeps for the tab.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const switchTo = Effect.fnUntraced(function*(scenario: string) {
  const { app } = yield* Activation
  const storage = KeyValueStore.prefix(yield* KeyValueStore.KeyValueStore, storagePrefix(app))

  yield* Effect.all([storage.remove(scenario + ":actions"), storage.remove(scenario + ":settings")]).pipe(
    Effect.catch((error) => Effect.logWarning("Preview could not forget a scenario", error))
  )

  const navigate = yield* Navigate
  yield* navigate("?preview=" + encodeURIComponent(scenario))
})

/**
 * Leave preview for this tab. The gate forgets the scenario on `?preview=off`.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const leave: Effect.Effect<void> = Navigate.use((navigate) => navigate("?preview=off"))
