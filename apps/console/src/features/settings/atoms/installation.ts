/**
 * Host-managed updates for the active owner.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import { releaseAction } from "@envoyos/protocol/Installation"
import { Effect, Schema } from "effect"

import type { Projection } from "../../../atoms/context.ts"
import type { Operation } from "../../../atoms/operation.ts"

/** @internal */
export const installationQuery = EnvoyosApiClient.query("workspaceMaintenance", "installation", {
  reactivityKeys: queryKeys.platform.list
})
const change = EnvoyosApiClient.mutation("workspaceMaintenance", "requestChange")

/** @internal */
export const updates: Projection = (_, get) =>
  get.result(installationQuery).pipe(
    Effect.map((status) => status ? [status] : [])
  )

/** @internal */
export const installationChange: Operation = ({ row }, get) =>
  Schema.decodeUnknownEffect(releaseAction)(row).pipe(
    Effect.flatMap((payload) => get.setResult(change, { payload, reactivityKeys: queryKeys.platform.invalidate }))
  )
