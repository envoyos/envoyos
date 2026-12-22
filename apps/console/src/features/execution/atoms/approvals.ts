/**
 * Approval requests and the owner's decision on one.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import { Effect } from "effect"
import { Atom } from "effect/reactivity"

import { endpointWrite } from "../../../atoms/endpointWrite.ts"
import type { Approval } from "../model/approval.ts"

/**
 * Every approval request, with `Pending` as the status of an undecided one.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const approvalsAtom = Atom.mapResult(
  EnvoyosApiClient.query("execution", "approvals", {
    reactivityKeys: queryKeys.approvals.list,
    timeToLive: "1 minute"
  }),
  (items): ReadonlyArray<Approval> => items.map((item) => ({ ...item, status: item.decision ?? "Pending" }))
)

/**
 * The request the owner reviewed. The server refuses a decision whose digest no longer matches the request.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Decision {
  readonly digest: string
  readonly run: string | undefined
}

const decide = (id: string, decision: "approve" | "reject") =>
  EnvoyosApiClient.runtime.fn<Decision>()(
    Effect.fnUntraced(function*({ digest, run }) {
      const client = yield* EnvoyosApiClient
      const keys = [...queryKeys.approvals.changed(id), ...(run ? queryKeys.runs.changed(run) : [])]

      yield* client.execution[decision]({ params: { id }, payload: { digest } }).pipe(
        endpointWrite(keys)
      )
    })
  ).pipe(Atom.setIdleTTL(0))

/**
 * Let the waiting run continue.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const approveRun = Atom.family((id: string) => decide(id, "approve"))

/**
 * Stop the waiting run at this step.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const rejectRun = Atom.family((id: string) => decide(id, "reject"))
