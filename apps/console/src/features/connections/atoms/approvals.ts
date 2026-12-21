/**
 * Tool call history and the owner's review of pending calls.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import type { decision } from "@envoyos/protocol/Integrations"
import { type BindingId, ReceiptId } from "@envoyos/sdk/Identifiers"
import { Effect, Schema } from "effect"
import { Atom } from "effect/reactivity"

import { endpointWrite } from "../../../atoms/endpointWrite.ts"
import { previewQuery, previewView, previewWrite } from "../../../atoms/preview.ts"
import { Execution } from "../model/toolOperation.ts"
import { previewChange, previewRows } from "./previewFixtures.ts"

const decodeExecutions = previewRows(Execution)

const Review = Schema.Struct({
  receipt: Schema.Struct({ id: Schema.String, digest: Schema.String }),
  request: Schema.Struct({ input: Schema.Record(Schema.String, Schema.Unknown) })
})

const decodeReview = Schema.decodeUnknownEffect(Review)

/**
 * Recent tool calls, newest first.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const executionsAtom = previewQuery(
  Atom.mapResult(
    EnvoyosApiClient.query("integrations", "history", {
      reactivityKeys: queryKeys.executions.list,
      timeToLive: "1 minute"
    }),
    (executions): ReadonlyArray<Execution> => executions
  ),
  (preview, get) => preview.list(previewView("executions"), get).pipe(Effect.flatMap(decodeExecutions))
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
  previewWrite(
    EnvoyosApiClient.runtime.fn<void>()(
      Effect.fnUntraced(function*() {
        const client = yield* EnvoyosApiClient
        const review: ReviewedCall = yield* client.integrations.review({ params: { id } }).pipe(endpointWrite([]))

        return review
      })
    ),
    (_, preview, get) => previewChange(preview, get, "reviewOperation", { id }).pipe(Effect.flatMap(decodeReview))
  ).pipe(Atom.setIdleTTL(0))
)

/**
 * Approve, reject or settle one pending or unknown call at the digest the owner reviewed.
 * @stability unstable
 * @category writes
 * @since 0.0.1
 */
export const decideOperation = Atom.family((id: string) =>
  previewWrite(
    EnvoyosApiClient.runtime.fn<typeof decision.Type>()(
      Effect.fnUntraced(function*(payload) {
        const client = yield* EnvoyosApiClient

        return yield* client.integrations.decide({ params: { id }, payload }).pipe(
          endpointWrite([...queryKeys.executions.changed(id), ...queryKeys.flows.list]),
          Effect.asVoid
        )
      })
    ),
    (payload, preview, get) =>
      previewChange(preview, get, "decideOperation", { ...payload, id }, [executionsAtom]).pipe(Effect.asVoid)
  ).pipe(Atom.setIdleTTL(0))
)

/**
 * Run one approved owner call.
 * @stability unstable
 * @category writes
 * @since 0.0.1
 */
export const resumeTool = Atom.family((id: string) =>
  previewWrite(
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
    ),
    (_, preview, get) => previewChange(preview, get, "resumeTool", { id }, [executionsAtom]).pipe(Effect.asVoid)
  ).pipe(Atom.setIdleTTL(0))
)
