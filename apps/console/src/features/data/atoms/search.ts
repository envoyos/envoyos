/**
 * The search document projection and its rebuild.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import { Effect } from "effect"
import { Atom } from "effect/reactivity"

import { endpointWrite } from "../../../atoms/endpointWrite.ts"

/**
 * Document counts, index age and recent rebuilds.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const searchStatusAtom = EnvoyosApiClient.query("workspaceMaintenance", "status", {
  reactivityKeys: queryKeys.search.list,
  timeToLive: "1 minute"
})

/**
 * Rebuild the document projection from its providers, up to 20 batches in this request. Only search reads refresh.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const rebuildIndex = EnvoyosApiClient.runtime.fn<void>()(
  Effect.fnUntraced(function*() {
    const client = yield* EnvoyosApiClient

    return yield* client.workspaceMaintenance.rebuild({ payload: { steps: 20 } }).pipe(
      endpointWrite(queryKeys.search.invalidate)
    )
  })
).pipe(Atom.setIdleTTL(0))
