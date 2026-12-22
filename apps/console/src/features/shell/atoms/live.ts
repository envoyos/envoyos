/**
 * The Console's one live subscription.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { apiConnectionAtom, connectionOrigin } from "@envoyos/client/Connection"
import { liveSourceAtom, type Subscription } from "@envoyos/react/Live"
import { Effect, Stream } from "effect"
import { FetchHttpClient } from "effect/http"
import { Atom, Reactivity } from "effect/reactivity"

import { hintKeys } from "../../../lib/liveKeys.ts"

/**
 * The state of the live stream, for the reconnecting notice.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type LiveStatus = Parameters<NonNullable<Subscription["onStatus"]>>[0]

/**
 * Written by `liveAtom` while it is mounted.
 * @stability unstable
 * @category atoms
 * @since 0.0.1
 */
export const liveStatusAtom = Atom.make<LiveStatus>("connecting")

/**
 * Mount once per signed-in shell, keyed by the operator's principal. Each hint invalidates only the keys
 * `liveKeys` maps it to; a refresh after a reconnect or gap invalidates every resource. A revoked stream ends the session the same
 * way a 401 does, through `apiConnectionAtom`'s `onUnauthorized`. The stream comes from `liveSourceAtom`, which a
 * preview replaces with its simulated stream.
 *
 * ```tsx
 * import { useAtomMount } from "@envoyos/react/Runtime"
 * import { liveAtom } from "./features/shell/atoms/live.ts"
 *
 * function LiveUpdates({ principal }: { principal: string }) {
 *   useAtomMount(liveAtom(principal))
 *   return null
 * }
 * ```
 * @stability unstable
 * @category atoms
 * @since 0.0.1
 */
export const liveAtom = Atom.family((principal: string) =>
  EnvoyosApiClient.runtime.atom((get) => {
    const connection = get(apiConnectionAtom)
    if (!connection) return Effect.void

    // The server sends a refresh once the stream registers. The page's first reads started moments earlier, so
    // invalidating then would fetch every one of them twice. Later refreshes follow a reconnect or a gap and do count.
    let registered = false

    return get(liveSourceAtom).subscribe({
      baseUrl: connectionOrigin(connection) + "/system",
      app: "system",
      principal,
      onStatus: (status) => get.set(liveStatusAtom, status)
    }).pipe(
      Stream.runForEach((message) =>
        "revoked" in message
          ? Effect.sync(() => connection.onUnauthorized?.())
          : "refresh" in message && !registered
          ? Effect.sync(() => {
            registered = true
          })
          : Reactivity.invalidate(hintKeys(message))
      ),
      Effect.provide(FetchHttpClient.layer)
    )
  }).pipe(Atom.setIdleTTL(0))
)
