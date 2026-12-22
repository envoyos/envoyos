/**
 * Model-suggested list filters.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import type { filterRequest } from "@envoyos/protocol/Filters"
import { Effect } from "effect"
import { Atom } from "effect/reactivity"

import { endpointWrite } from "./endpointWrite.ts"

/**
 * Ask the Console filter role for rules that match a question. Only the question and the field names leave the
 * browser. The suggestion changes nothing on the server, so it invalidates no keys. Preview never calls it.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const suggestFilters = EnvoyosApiClient.runtime.fn<typeof filterRequest.Type>()(
  Effect.fnUntraced(function*(payload) {
    const client = yield* EnvoyosApiClient

    return yield* client.intelligence.filters({ payload }).pipe(endpointWrite([]))
  })
).pipe(Atom.setIdleTTL(0))
