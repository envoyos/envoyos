/**
 * The search document projection and its rebuild.
 * @stability unstable
 * @since 0.0.1
 */
import { SearchStatus } from "@envoyos/api/Workspace"
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import { Effect, Schema } from "effect"
import { Atom } from "effect/reactivity"

import { endpointWrite } from "../../../atoms/endpointWrite.ts"
import { previewQuery, previewView, previewWrite } from "../../../atoms/preview.ts"

const decodeStatus = Schema.decodeUnknownEffect(SearchStatus)

/**
 * Document counts, index age and recent rebuilds.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const searchStatusAtom = previewQuery(
  EnvoyosApiClient.query("workspaceMaintenance", "status", {
    reactivityKeys: queryKeys.search.list,
    timeToLive: "1 minute"
  }),
  (preview, get) =>
    preview.list(previewView("search"), get).pipe(
      Effect.flatMap((rows) => decodeStatus(Object.fromEntries(rows.map((row) => [String(row.name), row.value]))))
    )
)

/**
 * Rebuild the document projection from its providers, up to 20 batches in this request. Only search reads refresh.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const rebuildIndex = previewWrite(
  EnvoyosApiClient.runtime.fn<void>()(
    Effect.fnUntraced(function*() {
      const client = yield* EnvoyosApiClient

      return yield* client.workspaceMaintenance.rebuild({ payload: { steps: 20 } }).pipe(
        endpointWrite(queryKeys.search.invalidate)
      )
    })
  ),
  (_input, preview, get) =>
    preview.write("rebuild")({ row: {}, params: { id: "" }, key: "", value: "" }, get).pipe(
      Effect.flatMap(Schema.decodeUnknownEffect(SearchStatus.fields.rebuilds.value)),
      Effect.tap(() => Effect.sync(() => get.refresh(searchStatusAtom)))
    )
).pipe(Atom.setIdleTTL(0))
