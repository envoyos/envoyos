/**
 * Releases for the Deployments list and detail.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import { Effect, Schema } from "effect"
import { Atom } from "effect/reactivity"

import { previewQuery, previewView } from "../../../atoms/preview.ts"
import { Deployment } from "../model/deployment.ts"

const statusAtom = EnvoyosApiClient.query("system", "status", {
  reactivityKeys: queryKeys.platform.list,
  timeToLive: "1 minute"
})

const decodeHistory = Schema.decodeUnknownEffect(Schema.Array(Deployment))

/**
 * The running release, keyed by its revision. Preview reads its release history instead.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const deploymentsAtom = previewQuery(
  Atom.mapResult(
    statusAtom,
    (release): ReadonlyArray<Deployment> => [{ id: release.revision, name: "Current release", ...release }]
  ),
  (preview, get) =>
    preview.list(previewView("deployments"), get).pipe(
      Effect.flatMap((rows) => decodeHistory(rows.map((row) => ({ id: row.revision, ...row }))))
    )
)
