/**
 * Tool call history and the owner's review of pending calls.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import type { Decision } from "@envoyos/protocol/Integrations"
import { type BindingId, ReceiptId } from "@envoyos/sdk/Identifiers"
import { Effect, Schema } from "effect"
import { Atom } from "effect/reactivity"

import { endpointWrite } from "../../../atoms/endpointWrite.ts"
import type { Execution } from "../model/toolOperation.ts"

const Review = Schema.Struct({
  receipt: Schema.Struct({ id: Schema.String, digest: Schema.String }),
  request: Schema.Struct({ input: Schema.Record(Schema.String, Schema.Unknown) })
})

/**
 * Recent tool calls, newest first.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const executionsAtom = Atom.mapResult(
  EnvoyosApiClient.query("integrations", "history", {
    reactivityKeys: queryKeys.executions.list,
    timeToLive: "1 minute"
  }),
  (executions): ReadonlyArray<Execution> => executions
)

/**
 * The exact pending request of one call, with the digest a decision must name.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type ReviewedCall = typeof Review.Type

/**
 * Read the exact input of one pending call. The input is fetched only when the owner opens its review.
 * @stability unstable
 * @category writes
 * @since 0.0.1
 */
export const reviewOperation = Atom.family((id: string) =>
  EnvoyosApiClient.runtime.fn<void>()(
    Effect.fnUntraced(function*() {
      const client = yield* EnvoyosApiClient
      const review: ReviewedCall = yield* client.integrations.review({ params: { id } }).pipe(endpointWrite([]))

      return review
    })
  ).pipe(Atom.setIdleTTL(0))
)

/**
 * Approve, reject or settle one pending or unknown call at the digest the owner reviewed.
 * @stability unstable
 * @category writes
 * @since 0.0.1
 */
export const decideOperation = Atom.family((id: string) =>
  EnvoyosApiClient.runtime.fn<typeof Decision.Type>()(
    Effect.fnUntraced(function*(payload) {
      const client = yield* EnvoyosApiClient

      return yield* client.integrations.decide({ params: { id }, payload }).pipe(
        // An agent run waits on this call, and the approval queue and Home count it.
        endpointWrite([
          ...queryKeys.executions.changed(id),
          ...queryKeys.flows.list,
          ...queryKeys.approvals.list,
          ...queryKeys.agents.invalidate,
          ...queryKeys.home.list
        ]),
        Effect.asVoid
      )
    })
  ).pipe(Atom.setIdleTTL(0))
)

/**
 * Run one approved owner call.
 * @stability unstable
 * @category writes
 * @since 0.0.1
 */
export const resumeTool = Atom.family((id: string) =>
  EnvoyosApiClient.runtime.fn<{ readonly app: string; readonly binding: BindingId }>()(
    Effect.fnUntraced(function*({ app, binding }) {
      const client = yield* EnvoyosApiClient

      // Only owner calls with a receipt ID reach Resume, so a malformed ID is a defect.
      return yield* Schema.decodeUnknownEffect(ReceiptId)(id).pipe(
        Effect.flatMap((receipt) =>
          client.integrations.resumeOperation({ params: { app }, payload: { binding, receipt } })
        ),
        endpointWrite(queryKeys.executions.changed(id)),
        Effect.asVoid
      )
    })
  ).pipe(Atom.setIdleTTL(0))
)
