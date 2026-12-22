/**
 * Upload reservations and processing jobs, newest first.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import { Atom } from "effect/reactivity"

/**
 * One page of transfers and processing jobs after the `before` cursor (`""` for the first page). `next` is `null` on
 * the last page.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const uploadsAtom = Atom.family((before: string) =>
  EnvoyosApiClient.query("dashboard", "uploads", {
    query: before ? { before } : {},
    reactivityKeys: queryKeys.uploads.list,
    timeToLive: "1 minute"
  })
)
