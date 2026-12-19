/**
 * Home refreshes when the owner returns from another host.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import { retainOnOutage } from "@envoyos/react-host/Preferences"
import { Unauthorized } from "@envoyos/sdk/Errors"
import { AsyncResult, Atom } from "effect/reactivity"

/**
 * Share a single read between the launcher and activity widgets.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const homeAtom = EnvoyosApiClient.query("dashboard", "home", { reactivityKeys: queryKeys.home.list }).pipe(
  Atom.refreshOnWindowFocus,
  retainOnOutage,
  Atom.setIdleTTL(0)
)

/** @internal */
export const signedOut: typeof homeAtom = Atom.make(AsyncResult.fail(new Unauthorized()))
