/**
 * Home refreshes when the owner returns from another host.
 * @stability unstable
 * @since 0.0.1
 */
import { dashboard } from "@envoyos/api/Dashboard"
import * as Connection from "@envoyos/client/Connection"
import * as Endpoint from "@envoyos/client/Endpoint"
import { queryKeys } from "@envoyos/client/QueryKeys"
import { retainOnOutage } from "@envoyos/react-host/Preferences"
import { Unauthorized } from "@envoyos/sdk/Errors"
import { Effect } from "effect"
import { AsyncResult, Atom } from "effect/reactivity"

// The typed operator client would add every API group to the desktop's landing.
const readHome = Endpoint.make(dashboard.endpoints.home, { baseUrl: "" })

/**
 * Share a single read between the launcher and activity widgets.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const homeAtom = Connection.runtime.atom(Endpoint.declared(readHome({}))).pipe(
  Atom.withReactivity(queryKeys.home.list),
  Atom.refreshOnWindowFocus,
  retainOnOutage,
  Atom.setIdleTTL(0)
)

/** @internal */
export const signedOut: typeof homeAtom = Atom.make(AsyncResult.fail(new Unauthorized()))

type Dashboard = Atom.Type<typeof homeAtom>

const samples = Atom.make(Effect.promise(() => import("../preview/home.ts")))

/**
 * The Home summary gallery samples show: the one the preview serves its owner. It loads on first use, so the signed-in
 * desktop never downloads it.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const sampleAtom: Atom.Atom<Dashboard> = Atom.make((get) => {
  const loaded = get(samples)

  if (AsyncResult.isSuccess(loaded)) return AsyncResult.success(loaded.value.sample(Date.now()))
  if (AsyncResult.isFailure(loaded)) {
    return AsyncResult.failure<AsyncResult.AsyncResult.Success<Dashboard>>(loaded.cause)
  }

  return AsyncResult.initial(true)
})
