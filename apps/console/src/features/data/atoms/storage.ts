/**
 * Storage allocations per application, where app files live, and moving them.
 * @stability unstable
 * @since 0.0.1
 */
import { StorageAllocation } from "@envoyos/api/Dashboard"
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import { Effect, Option, Schema } from "effect"
import { AsyncResult, Atom } from "effect/reactivity"

import { endpointWrite } from "../../../atoms/endpointWrite.ts"
import { previewQuery, previewView } from "../../../atoms/preview.ts"
import { refreshWhileVisible } from "../../../atoms/refreshPolicy.ts"

const decodeAllocations = Schema.decodeUnknownEffect(Schema.Array(StorageAllocation))

/**
 * One page of allocations, starting after the `before` cursor (`""` for the first page). `next` is the cursor of the
 * following page, or `null` on the last one. Preview reads its allocations as one page.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const storageAtom = Atom.family((before: string) =>
  previewQuery(
    EnvoyosApiClient.query("dashboard", "storage", {
      query: before ? { before } : {},
      reactivityKeys: queryKeys.storage.list,
      timeToLive: "1 minute"
    }),
    (preview, get) =>
      preview.list(previewView("storage"), get).pipe(
        Effect.flatMap((rows) => decodeAllocations(rows.map((row) => ({ principals: [], ...row })))),
        Effect.map((items) => ({ items, next: null }))
      )
  )
)

/**
 * Where app files live. It polls every 3 seconds while files move, and only while the page is visible. Preview has no
 * file location, so its screen hides the section.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const storagePlacementAtom = EnvoyosApiClient.query("dashboard", "storagePlacement", {
  reactivityKeys: queryKeys.storage.detail("placement"),
  timeToLive: "1 minute"
}).pipe(
  refreshWhileVisible((result) =>
    Option.getOrUndefined(AsyncResult.value(result))?.state === "moving" ? "3 seconds" : undefined
  )
)

/**
 * Move new uploads and existing files to `destination`, or release the rollback copies, at the placement `revision`
 * the owner reviewed. A stale revision fails `Conflict`; an old session fails `FreshSignInRequired`. Only storage
 * reads refresh.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const moveStorage = EnvoyosApiClient.runtime.fn<{
  readonly destination: "local" | "primary" | "release"
  readonly revision: string
}>()(
  Effect.fnUntraced(function*(payload) {
    const client = yield* EnvoyosApiClient

    return yield* client.dashboard.moveStorage({ payload }).pipe(endpointWrite(queryKeys.storage.invalidate))
  })
).pipe(Atom.setIdleTTL(0))
