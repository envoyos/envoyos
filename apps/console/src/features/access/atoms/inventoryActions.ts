/**
 * Access changes.
 * @stability unstable
 * @since 0.0.1
 */
import { AccessChange } from "@envoyos/api/Dashboard"
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import { Effect, Schema } from "effect"

import type { Operation } from "../../../atoms/operation.ts"

const dashboardChangeAccessAtom = EnvoyosApiClient.mutation("dashboard", "changeAccess")

function changeAccess(action: typeof AccessChange.Type["action"]): Operation {
  return ({ params, row }, get) => {
    const input = action === "confirm" || action === "disable"
      ? { action, guestId: row.guest }
      : action === "narrow"
      ? { action, actions: row.actions, revision: row.revision }
      : { action }

    return Schema.decodeUnknownEffect(AccessChange)(input).pipe(
      Effect.flatMap((payload) => get.setResult(dashboardChangeAccessAtom, {
        reactivityKeys: queryKeys.inventory.invalidate,
        params,
        payload
      }))
    )
  }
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
  disableGuest: changeAccess("disable"),
  narrow: changeAccess("narrow"),
  reset: changeAccess("reset"),
  revoke: changeAccess("revoke"),
  unpublish: changeAccess("unpublish")
} satisfies Record<string, Operation>
