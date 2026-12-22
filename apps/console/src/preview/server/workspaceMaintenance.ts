/**
 * The `workspaceMaintenance` group: installation settings, workloads, cache, search and retention. Reads answer from the world through `workspaceMaintenanceFixtures`, so the encode
 * test checks what is served. An endpoint the world does not cover yet dies with `unsimulated`; the route test
 * reports it. Endpoints are grouped by the domain that simulates them.
 * @stability unstable
 * @since 0.0.1
 */
import type { workspaceMaintenance } from "@envoyos/api/Workspace"
import { EnvoyosApi } from "@envoyos/client/Atoms"
import type * as Testing from "@envoyos/preview/Testing"
import { unsimulated } from "@envoyos/preview/Transport"
import { HttpApiBuilder } from "effect/http-api"

import type { World } from "../world/World.ts"

/**
 * What each simulated read of `workspaceMaintenance` serves, built from the world.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export const workspaceMaintenanceFixtures = {
  workspaceMaintenance: {}
} satisfies Testing.Fixtures<typeof workspaceMaintenance, World>

/**
 * The `workspaceMaintenance` handlers.
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const workspaceMaintenanceGroup = HttpApiBuilder.group(
  EnvoyosApi,
  "workspaceMaintenance",
  (handlers) =>
    handlers.handleAll({
      // Domain A: platform, settings and overview
      installation: () => unsimulated("workspaceMaintenance", "installation"),
      requestChange: () => unsimulated("workspaceMaintenance", "requestChange"),
      infrastructure: () => unsimulated("workspaceMaintenance", "infrastructure"),
      workloads: () => unsimulated("workspaceMaintenance", "workloads"),
      capability: () => unsimulated("workspaceMaintenance", "capability"),
      schedule: () => unsimulated("workspaceMaintenance", "schedule"),

      // Domain B: execution, activity, access and data
      quota: () => unsimulated("workspaceMaintenance", "quota"),
      cache: () => unsimulated("workspaceMaintenance", "cache"),
      status: () => unsimulated("workspaceMaintenance", "status"),
      rebuild: () => unsimulated("workspaceMaintenance", "rebuild"),
      models: () => unsimulated("workspaceMaintenance", "models"),
      addModel: () => unsimulated("workspaceMaintenance", "addModel"),
      activateModel: () => unsimulated("workspaceMaintenance", "activateModel"),
      retention: () => unsimulated("workspaceMaintenance", "retention"),
      changeRetention: () => unsimulated("workspaceMaintenance", "changeRetention")
    })
)
