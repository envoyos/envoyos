/**
 * The `dashboard` group: the home widgets, run origins, storage and access lists. Reads answer from the world through `dashboardFixtures`, so the encode
 * test checks what is served. An endpoint the world does not cover yet dies with `unsimulated`; the route test
 * reports it. Endpoints are grouped by the domain that simulates them.
 * @stability unstable
 * @since 0.0.1
 */
import type { dashboard } from "@envoyos/api/Dashboard"
import { EnvoyosApi } from "@envoyos/client/Atoms"
import * as Store from "@envoyos/preview/Store"
import type * as Testing from "@envoyos/preview/Testing"
import { unsimulated } from "@envoyos/preview/Transport"
import { Effect } from "effect"
import { HttpApiBuilder } from "effect/http-api"

import type { World } from "../world/World.ts"

const world = Store.read<World>()

/**
 * What each simulated read of `dashboard` serves, built from the world.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export const dashboardFixtures = {
  dashboard: {
    // Domain A: platform, settings and overview
    // Inbox, runs and approvals belong to domain B's slices, which fill them in.
    home: (world) => ({
      apps: world.platform.installed.filter((app) => app.web && app.status === "active").map((app) => ({
        id: app.slug,
        name: app.name,
        host: new URL(app.origin).host,
        installation: app.id,
        revision: app.revision,
        origin: app.origin
      })),
      inbox: [],
      runs: [],
      approvals: [],
      machines: world.platform.machines.filter((machine) => !machine.revoked).map((machine) => ({
        id: machine.id,
        name: machine.label,
        heartbeat: machine.heartbeat,
        draining: machine.draining
      }))
    })
  }
} satisfies Testing.Fixtures<typeof dashboard, World>

/**
 * The `dashboard` handlers.
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const dashboardGroup = HttpApiBuilder.group(EnvoyosApi, "dashboard", (handlers) =>
  handlers.handleAll({
    // Domain A: platform, settings and overview
    // Console renders no Home widgets. Home's preview answers this with its own snapshots.
    widget: () => Effect.succeed(null),
    home: () => Effect.map(world, dashboardFixtures.dashboard.home),

    // Domain B: execution, activity, access and data
    runOrigin: () => unsimulated("dashboard", "runOrigin"),
    storage: () => unsimulated("dashboard", "storage"),
    uploads: () => unsimulated("dashboard", "uploads"),
    storagePlacement: () => unsimulated("dashboard", "storagePlacement"),
    moveStorage: () => unsimulated("dashboard", "moveStorage"),
    changeAccess: () => unsimulated("dashboard", "changeAccess"),
    accessSessions: () => unsimulated("dashboard", "accessSessions"),
    accessDevices: () => unsimulated("dashboard", "accessDevices"),
    accessGuests: () => unsimulated("dashboard", "accessGuests"),
    accessCredentials: () => unsimulated("dashboard", "accessCredentials"),
    accessShares: () => unsimulated("dashboard", "accessShares"),
    accessAudit: () => unsimulated("dashboard", "accessAudit")
  }))
