/**
 * How long the workspace keeps history, and the owner's change to it.
 * @stability unstable
 * @since 0.0.1
 */
import { RetentionChange } from "@envoyos/api/Workspace"
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import { Effect, Schema } from "effect"

import type { Projection } from "../../../atoms/context.ts"
import type { Operation } from "../../../atoms/operation.ts"

const retention = EnvoyosApiClient.query("workspaceMaintenance", "retention", {
  reactivityKeys: queryKeys.inventory.list
})

const changeRetention = EnvoyosApiClient.mutation("workspaceMaintenance", "changeRetention")

/**
 * Read the policy, its revision and the last retention pass as the page's one row.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const retentionQueries = {
  retention: (_view, get) => get.result(retention).pipe(Effect.map((status) => [status]))
} satisfies Record<string, Projection>

/**
 * Save the whole policy with the revision it was read at. A stale revision fails `Conflict`, and a session older than
 * the fresh sign-in window fails `FreshSignInRequired`.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const retentionCommands = {
  changeRetention: ({ row }, get) =>
    Schema.decodeUnknownEffect(RetentionChange)(row).pipe(
      Effect.flatMap((payload) =>
        get.setResult(changeRetention, { payload, reactivityKeys: queryKeys.inventory.invalidate })
      )
    )
} satisfies Record<string, Operation>
