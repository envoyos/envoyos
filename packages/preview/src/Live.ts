/**
 * The simulated live stream. It feeds the hints actions announce into the app's live client, in the shape production
 * sends, and follows the panel's live mode. Set `source` on the app's registry as `liveSourceAtom` from
 * `@envoyos/react/Live`; the code that consumes the stream stays the same in both modes.
 * @stability unstable
 * @since 0.0.1
 */
import type { LiveSource, Subscription } from "@envoyos/react/Live"
import type { LiveMessage } from "@envoyos/sdk/Live"
import * as Effect from "effect/Effect"
import * as PubSub from "effect/PubSub"
import * as Queue from "effect/Queue"
import * as Stream from "effect/Stream"
import * as SubscriptionRef from "effect/SubscriptionRef"

import type * as Settings from "./Settings.ts"
import { Store } from "./Store.ts"

type Message = typeof LiveMessage.Type

const wanted = (subscription: Subscription, message: Message) =>
  !("app" in message) ||
  message.app === subscription.app &&
    (!subscription.resource || message.resource === subscription.resource) &&
    (!subscription.id || message.id === subscription.id)

/**
 * Subscribe to the store's announcements under `subscription`'s filter, as `subscribe` does to the server.
 *
 * - `connected`: reports `connected`, sends a `refresh` as the server does once a stream registers, then every hint.
 * - `dropped`: reports `disconnected` and drops hints. Back to `connected`, it reconnects with a `refresh`.
 * - `outdated`: reports `closed` and drops hints, as a stream refused by a newer release.
 * - `signedOut`: sends `revoked`, reports `revoked` and ends, as a revoked session does.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const subscribe = (store: Store["Service"], subscription: Subscription): Stream.Stream<Message> =>
  Stream.callback<Message>((queue) =>
    Effect.gen(function*() {
      let mode: Settings.LiveMode | undefined

      const follow = (next: Settings.LiveMode) =>
        Effect.sync(() => {
          if (next === mode) return

          const previous = mode
          mode = next
          if (next === "signedOut") {
            Queue.offerUnsafe(queue, { revoked: true })
            subscription.onStatus?.("revoked")
            Queue.endUnsafe(queue)
            return
          }
          if (next === "dropped") return subscription.onStatus?.("disconnected")
          if (next === "outdated") return subscription.onStatus?.("closed")

          // The refresh is queued first: a status callback may resume a waiting fiber before this one continues.
          if (previous === undefined) subscription.onStatus?.("connecting")
          Queue.offerUnsafe(queue, { refresh: true })
          subscription.onStatus?.("connected")
        })

      // Subscribed before the first status, so a hint announced once the app sees `connected` always arrives.
      const announcements = yield* PubSub.subscribe(store.messages)
      yield* PubSub.take(announcements).pipe(
        Effect.flatMap((message) =>
          Effect.sync(() => {
            if (mode === "connected" && wanted(subscription, message)) Queue.offerUnsafe(queue, message)
          })
        ),
        Effect.forever,
        Effect.forkScoped
      )

      yield* SubscriptionRef.changes(store.settings).pipe(
        Stream.map((settings) => settings.live),
        Stream.runForEach(follow),
        Effect.forkScoped
      )
    })
  )

/**
 * The live source for the app's registry.
 *
 * ```ts
 * registry.set(liveSourceAtom, yield* Live.source)
 * ```
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const source: Effect.Effect<LiveSource, never, Store> = Store.useSync((store): LiveSource => ({
  subscribe: (subscription) => subscribe(store, subscription)
}))
