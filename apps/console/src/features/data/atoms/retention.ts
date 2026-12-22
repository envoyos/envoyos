/**
 * How long the workspace keeps history, and the owner's change to it.
 * @stability unstable
 * @since 0.0.1
 */
import type { RetentionChange } from "@envoyos/api/Workspace"
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import { Effect } from "effect"
import { Atom } from "effect/reactivity"

import { endpointWrite } from "../../../atoms/endpointWrite.ts"

/**
 * The policy, its revision and the last retention pass.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const retentionAtom = EnvoyosApiClient.query("workspaceMaintenance", "retention", {
  reactivityKeys: queryKeys.retention.list,
  timeToLive: "1 minute"
})

/**
 * Save the whole policy with the revision it was read at. A stale revision fails `Conflict`, and a session older than
 * the fresh sign-in window fails `FreshSignInRequired`. Only retention reads refresh.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const changeRetention = EnvoyosApiClient.runtime.fn<typeof RetentionChange.Type>()(
  Effect.fnUntraced(function*(payload) {
    const client = yield* EnvoyosApiClient

    return yield* client.workspaceMaintenance.changeRetention({ payload }).pipe(
      endpointWrite(queryKeys.retention.invalidate)
    )
  })
).pipe(Atom.setIdleTTL(0))
