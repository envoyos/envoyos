/**
 * Host-managed updates for the active owner.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import { releaseAction } from "@envoyos/protocol/Installation"
import { Effect, Option, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"

import type { Projection } from "../../../atoms/context.ts"
import type { Operation } from "../../../atoms/operation.ts"
import { refreshWhileVisible } from "../../../atoms/refreshPolicy.ts"

/**
 * The installed release. It polls every 5 seconds while a change is pending, every minute while one is scheduled,
 * and not at all otherwise, only while the page is visible.
 * @internal
 */
export const installationAtom = EnvoyosApiClient.query("workspaceMaintenance", "installation", {
  reactivityKeys: queryKeys.platform.list
}).pipe(refreshWhileVisible((result) => {
  const status = Option.getOrUndefined(AsyncResult.value(result))
  if (status?.pending) return "5 seconds"

  return status?.scheduled ? "60 seconds" : undefined
}))
const change = EnvoyosApiClient.mutation("workspaceMaintenance", "requestChange")

/** @internal */
export const updates: Projection = (_, get) =>
  get.result(installationAtom).pipe(
    Effect.map((status) => status ? [status] : [])
  )

/** @internal */
export const installationChange: Operation = ({ row }, get) =>
  Schema.decodeUnknownEffect(releaseAction)(row).pipe(
    Effect.flatMap((payload) => get.setResult(change, { payload, reactivityKeys: queryKeys.platform.invalidate }))
  )
