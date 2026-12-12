/**
 * Inventory projections for the current route.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import { Effect } from "effect"
import { Atom } from "effect/reactivity"

import { type Projection, rows } from "./context.ts"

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

function inventoryProjection(
  section: "storage" | "uploads" | "devices" | "sessions" | "audit" | "shares" | "guests" | "credentials"
): Projection {
  const inventoryAtom = Atom.family((before: string) =>
    EnvoyosApiClient.query("dashboard", "inventory", {
      params: { section },
      query: before ? { before } : {},
      reactivityKeys: queryKeys.inventory.list
    })
  )

  return ({ before }, get) => get.result(inventoryAtom(before))
}

/**
 * Read inventory endpoints through the current grant.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const inventoryQueries = {
  "storage": inventoryProjection("storage"),
  "uploads": inventoryProjection("uploads"),
  "devices": inventoryProjection("devices"),
  "sessions": inventoryProjection("sessions"),
  "audit": inventoryProjection("audit"),
  "shares": inventoryProjection("shares"),
  "guests": inventoryProjection("guests"),
  "credentials": inventoryProjection("credentials"),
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
