/**
 * Each app's worker policy and the owner's change to one.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import { Effect } from "effect"
import { Atom } from "effect/reactivity"

import { endpointWrite } from "../../../atoms/endpointWrite.ts"
import type { WorkerPolicyChange } from "../model/workerPolicy.ts"

/**
 * Every app's worker policy, with its dispatch state.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const workerPoliciesAtom = EnvoyosApiClient.query("execution", "policies", {
  reactivityKeys: queryKeys.workers.list,
  timeToLive: "1 minute"
})

/**
 * Change one app's dispatch mode, limits and working hours. The revision fences a change made on an older policy.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const updatePolicy = Atom.family((app: string) =>
  EnvoyosApiClient.runtime.fn<WorkerPolicyChange>()(
    Effect.fnUntraced(function*(payload) {
      const client = yield* EnvoyosApiClient

      yield* client.execution.policy({ params: { id: app }, payload }).pipe(
        endpointWrite(queryKeys.workers.changed(app))
      )
    })
  ).pipe(Atom.setIdleTTL(0))
)
