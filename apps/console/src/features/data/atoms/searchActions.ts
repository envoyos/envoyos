/**
 * Search document projection maintenance.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"

import type { Operation } from "../../../atoms/operation.ts"

const workspaceMaintenanceRebuildAtom = EnvoyosApiClient.mutation("workspaceMaintenance", "rebuild")

/**
 * Rebuild the search document projection from its providers.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const searchCommands = {
  rebuild: (_, get) =>
    get.setResult(workspaceMaintenanceRebuildAtom, {
      reactivityKeys: queryKeys.inventory.invalidate,
      payload: { steps: 20 }
    })
} satisfies Record<string, Operation>
