/**
 * Releases for the Deployments list and detail.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import { Atom } from "effect/reactivity"

import type { Deployment } from "../model/deployment.ts"

const statusAtom = EnvoyosApiClient.query("system", "status", {
  reactivityKeys: queryKeys.platform.list,
  timeToLive: "1 minute"
})

/**
 * The running release, keyed by its revision.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const deploymentsAtom = Atom.mapResult(
  statusAtom,
  (release): ReadonlyArray<Deployment> => [{ id: release.revision, name: "Current release", ...release }]
)
