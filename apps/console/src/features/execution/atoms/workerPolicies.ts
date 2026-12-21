/**
 * Each app's worker policy and the owner's change to one.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import { Effect, Schema } from "effect"
import { Atom } from "effect/reactivity"

import { endpointWrite } from "../../../atoms/endpointWrite.ts"
import { previewQuery, previewView, previewWrite } from "../../../atoms/preview.ts"
import { WorkerPolicy, type WorkerPolicyChange } from "../model/workerPolicy.ts"

const decodePolicies = Schema.decodeUnknownEffect(Schema.Array(WorkerPolicy))

/**
 * Every app's worker policy, with its dispatch state.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const workerPoliciesAtom = previewQuery<ReadonlyArray<WorkerPolicy>, unknown>(
  EnvoyosApiClient.query("execution", "policies", { reactivityKeys: queryKeys.workers.list, timeToLive: "1 minute" }),
  (preview, get) => preview.detail(previewView("queues", "policies"), get).pipe(Effect.flatMap(decodePolicies))
)

/**
 * Change one app's dispatch mode, limits and working hours. The revision fences a change made on an older policy.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const updatePolicy = Atom.family((app: string) =>
  previewWrite(
    EnvoyosApiClient.runtime.fn<WorkerPolicyChange>()(
      Effect.fnUntraced(function*(payload) {
        const client = yield* EnvoyosApiClient

        yield* client.execution.policy({ params: { id: app }, payload }).pipe(
          endpointWrite(queryKeys.workers.changed(app))
        )
      })
    ),
    (payload, preview, get) =>
      preview.write("workerPolicy")({ row: { ...payload, id: app }, params: { id: app }, key: "", value: "" }, get)
        .pipe(
          Effect.andThen(Effect.sync(() => get.refresh(workerPoliciesAtom)))
        )
  ).pipe(Atom.setIdleTTL(0))
)
