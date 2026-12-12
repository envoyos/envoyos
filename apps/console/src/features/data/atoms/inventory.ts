/**
 * Inventory projections for the current route.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import { Effect } from "effect"
import { inventoryProjection } from "../../../atoms/inventory.ts"

import { type Projection, rows } from "../../../atoms/context.ts"

const recoveryStatusAtom = EnvoyosApiClient.query("recovery", "status", {
  reactivityKeys: queryKeys.inventory.list
})

const recoveryPointsAtom = EnvoyosApiClient.query("recovery", "points", {
  reactivityKeys: queryKeys.inventory.list
})

const workspaceMaintenanceCacheAtom = EnvoyosApiClient.query("workspaceMaintenance", "cache", {
  reactivityKeys: queryKeys.inventory.list
})

const workspaceMaintenanceStatusAtom = EnvoyosApiClient.query("workspaceMaintenance", "status", {
  reactivityKeys: queryKeys.inventory.list
})

/**
 * Read inventory endpoints through the current grant.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const inventoryQueries = {
  "storage": inventoryProjection("storage"),
  "uploads": inventoryProjection("uploads"),
  "backups": Effect.fnUntraced(function*(_view, get) {
    return [
      ...rows(yield* get.result(recoveryStatusAtom)).map((item) => ({
        ...item,
        section: "Recovery"
      })),
      ...yield* get.result(recoveryPointsAtom)
    ]
  }),
  "cache": (_view, get) => get.result(workspaceMaintenanceCacheAtom).pipe(Effect.map(rows)),
  "search": (_view, get) => get.result(workspaceMaintenanceStatusAtom).pipe(Effect.map(rows))
} satisfies Record<string, Projection>
