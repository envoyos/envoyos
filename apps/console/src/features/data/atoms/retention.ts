/**
 * How long the workspace keeps history, and the owner's change to it.
 * @stability unstable
 * @since 0.0.1
 */
import { type RetentionChange, RetentionStatus } from "@envoyos/api/Workspace"
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import { Effect, Schema } from "effect"
import { Atom } from "effect/reactivity"

import { endpointWrite } from "../../../atoms/endpointWrite.ts"
import { previewQuery, previewView, previewWrite } from "../../../atoms/preview.ts"

const decodeStatus = Schema.decodeUnknownEffect(RetentionStatus)
const decodeSaved = Schema.decodeUnknownEffect(Schema.Struct({ revision: Schema.Int }))

/**
 * The policy, its revision and the last retention pass.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const retentionAtom = previewQuery(
  EnvoyosApiClient.query("workspaceMaintenance", "retention", {
    reactivityKeys: queryKeys.retention.list,
    timeToLive: "1 minute"
  }),
  (preview, get) => preview.list(previewView("retention"), get).pipe(Effect.flatMap(([row]) => decodeStatus(row)))
)

/**
 * Save the whole policy with the revision it was read at. A stale revision fails `Conflict`, and a session older than
 * the fresh sign-in window fails `FreshSignInRequired`. Only retention reads refresh.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const changeRetention = previewWrite(
  EnvoyosApiClient.runtime.fn<typeof RetentionChange.Type>()(
    Effect.fnUntraced(function*(payload) {
      const client = yield* EnvoyosApiClient

      return yield* client.workspaceMaintenance.changeRetention({ payload }).pipe(
        endpointWrite(queryKeys.retention.invalidate)
      )
    })
  ),
  (payload, preview, get) =>
    preview.write("changeRetention")({ row: payload, params: { id: "" }, key: "", value: "" }, get).pipe(
      Effect.flatMap(decodeSaved),
      Effect.tap(() => Effect.sync(() => get.refresh(retentionAtom)))
    )
).pipe(Atom.setIdleTTL(0))
