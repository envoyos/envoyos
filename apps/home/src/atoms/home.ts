/**
 * Home refreshes when the owner returns from another host.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import { retainOnOutage } from "@envoyos/react-host/Preferences"
import { Unauthorized } from "@envoyos/sdk/Errors"
import { Effect } from "effect"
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

type Dashboard = Atom.Type<typeof homeAtom>

const examples = Atom.make(Effect.promise(() => import("../preview/home.ts")))

/**
 * Preview scenarios and gallery samples read local fixtures. The fixtures load on first use, so the signed-in desktop
 * never downloads them.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const exampleAtom = Atom.family((scenario: string): Atom.Atom<Dashboard> =>
  Atom.make((get) => {
    const loaded = get(examples)

    if (AsyncResult.isSuccess(loaded)) return get(loaded.value.example(scenario))
    if (AsyncResult.isFailure(loaded)) {
      return AsyncResult.failure<AsyncResult.AsyncResult.Success<Dashboard>>(loaded.cause)
    }
    return AsyncResult.initial(true)
  })
)
