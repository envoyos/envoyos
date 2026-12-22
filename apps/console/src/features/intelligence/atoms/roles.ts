/**
 * AI roles apps declare, and model tests against them.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import type { EvaluationRequest } from "@envoyos/protocol/Knowledge"
import { Effect } from "effect"

import { endpointWrite } from "../../../atoms/endpointWrite.ts"

/**
 * The roles active apps with Intelligence access declare. Installing or changing an app changes this list.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const rolesAtom = EnvoyosApiClient.query("intelligence", "roles", {
  reactivityKeys: queryKeys.platform.list,
  timeToLive: "1 minute"
})

/**
 * Run a model test. A paid test records a request and a charge, so usage and budgets change.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const testModel = EnvoyosApiClient.runtime.fn<typeof EvaluationRequest.Type>()(
  Effect.fnUntraced(function*(payload) {
    const client = yield* EnvoyosApiClient

    return yield* client.intelligence.evaluate({ payload }).pipe(
      endpointWrite([...queryKeys.usage.invalidate, ...queryKeys.budgets.invalidate])
    )
  })
)
