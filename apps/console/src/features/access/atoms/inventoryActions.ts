/**
 * Access changes.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"

import type { Operation } from "../../../atoms/operation.ts"

const dashboardChangeAccessAtom = EnvoyosApiClient.mutation("dashboard", "changeAccess")

function changeAccess(action: "cancel" | "confirm" | "reset" | "revoke" | "unpublish"): Operation {
  return ({ params }, get) => get.setResult(dashboardChangeAccessAtom, {
    reactivityKeys: queryKeys.inventory.invalidate,
    params,
    payload: { action }
  })
}

/**
 * Access changes for the current grant.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const inventoryCommands = {
  remove: changeAccess("cancel"),
  confirm: changeAccess("confirm"),
  reset: changeAccess("reset"),
  revoke: changeAccess("revoke"),
  unpublish: changeAccess("unpublish")
} satisfies Record<string, Operation>
