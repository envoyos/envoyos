/**
 * The dashboard and Home startup groups, served from the world. Home reads only `home` and `bootstrap`; the
 * Console-only endpoints of the shared group answer `unsimulated`.
 * @stability unstable
 * @since 0.0.1
 */
import * as Store from "@envoyos/preview/Store"
import { unsimulated } from "@envoyos/preview/Transport"
import { Unauthorized } from "@envoyos/sdk/Errors"
import { Effect } from "effect"
import { HttpApiBuilder } from "effect/http-api"

import { HomeApi } from "../api.ts"
import { bootstrapFor, fixtures } from "../fixtures.ts"
import type { World } from "../world/World.ts"
import { currentSession } from "./security.ts"

const world = Store.read<World>()

const bootstrap = HttpApiBuilder.group(HomeApi, "dashboardBootstrap", (handlers) =>
  handlers.handle(
    "bootstrap",
    Effect.fnUntraced(function*() {
      const session = yield* currentSession
      if (session === "signedOut") return yield* new Unauthorized()

      return bootstrapFor(yield* world, session)
    })
  ))

const dashboard = HttpApiBuilder.group(HomeApi, "dashboard", (handlers) =>
  handlers.handleAll({
    home: () => Effect.map(world, fixtures.dashboard.home),
    widget: () => unsimulated("dashboard", "widget"),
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

/**
 * The dashboard groups.
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const desktop = [bootstrap, dashboard] as const
