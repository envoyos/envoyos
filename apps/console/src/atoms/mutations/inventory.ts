/**
 * Access and index maintenance.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"

import type { Operation } from "./input.ts"

const dashboardChangeAccessAtom = EnvoyosApiClient.mutation("dashboard", "changeAccess")

const workspaceMaintenanceRebuildAtom = EnvoyosApiClient.mutation("workspaceMaintenance", "rebuild")

function changeAccess(action: "cancel" | "confirm" | "reset" | "revoke" | "unpublish"): Operation {
  return ({ params }, get) => get.setResult(dashboardChangeAccessAtom, {
    reactivityKeys: queryKeys.inventory.invalidate,
    params,
    payload: { action }
  })
}

/**
 * Access and index maintenance for the current grant.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const inventoryCommands = {
  remove: changeAccess("cancel"),
  confirm: changeAccess("confirm"),
  reset: changeAccess("reset"),
  revoke: changeAccess("revoke"),
  unpublish: changeAccess("unpublish"),

  rebuild: ({ row }, get) => get.setResult(workspaceMaintenanceRebuildAtom, {
    reactivityKeys: queryKeys.inventory.invalidate,
    payload: { model: row.value === "fixture-v1" ? "fixture-v1" : "fixture-v2", steps: 20 }
  })
} satisfies Record<string, Operation>
