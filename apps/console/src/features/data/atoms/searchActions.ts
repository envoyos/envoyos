/**
 * Search index maintenance.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"

import type { Operation } from "../../../atoms/operation.ts"

const activate = EnvoyosApiClient.mutation("workspaceMaintenance", "activateModel")
const workspaceMaintenanceRebuildAtom = EnvoyosApiClient.mutation("workspaceMaintenance", "rebuild")

/**
 * Rebuild the active search index.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const searchCommands = {
  activateIndex: ({ row }, get) =>
    get.setResult(activate, {
      reactivityKeys: queryKeys.inventory.invalidate,
      params: { key: String(row.value) }
    }),
  rebuild: (_, get) => get.setResult(workspaceMaintenanceRebuildAtom, {
    reactivityKeys: queryKeys.inventory.invalidate,
    payload: { steps: 20 }
  })
} satisfies Record<string, Operation>
