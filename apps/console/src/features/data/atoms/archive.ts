/**
 * Backup, recovery test and off-site copy requests to the host agent.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import { Effect } from "effect"
import { Atom } from "effect/reactivity"

import { endpointWrite } from "../../../atoms/endpointWrite.ts"

/**
 * Queue one archive step on the host. The host records a receipt with the returned id in its status, so only host
 * reads refresh. Needs a fresh sign-in.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const archiveRequest = EnvoyosApiClient.runtime.fn<"now" | "drill" | "check" | "replicate">()(
  Effect.fnUntraced(function*(step) {
    const client = yield* EnvoyosApiClient

    return yield* client.installations.submit({ payload: { action: "archive", step } }).pipe(
      endpointWrite(queryKeys.host.invalidate)
    )
  })
).pipe(Atom.setIdleTTL(0))
