/**
 * The `installations` group: installations and the application host. Reads answer from the world through `installationsFixtures`, so the encode
 * test checks what is served. An endpoint the world does not cover yet dies with `unsimulated`; the route test
 * reports it. Endpoints are grouped by the domain that simulates them.
 * @stability unstable
 * @since 0.0.1
 */
import type { installations } from "@envoyos/api/Installations"
import { EnvoyosApi } from "@envoyos/client/Atoms"
import * as Store from "@envoyos/preview/Store"
import type * as Testing from "@envoyos/preview/Testing"
import { unsimulated } from "@envoyos/preview/Transport"
import { Effect } from "effect"
import { HttpApiBuilder } from "effect/http-api"

import type { World } from "../world/World.ts"

const world = Store.read<World>()

/**
 * What each simulated read of `installations` serves, built from the world.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export const installationsFixtures = {
  installations: {
    // Domain A: platform, settings and overview
    list: (world) => world.platform.installed
  }
} satisfies Testing.Fixtures<typeof installations, World>

/**
 * The `installations` handlers.
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const installationsGroup = HttpApiBuilder.group(EnvoyosApi, "installations", (handlers) =>
  handlers.handleAll({
    // Domain A: platform, settings and overview
    kitDownload: () => unsimulated("installations", "kitDownload"),
    download: () => unsimulated("installations", "download"),
    agent: () => unsimulated("installations", "agent"),
    domainLink: () => unsimulated("installations", "domainLink"),
    planConfiguration: () => unsimulated("installations", "planConfiguration"),
    submit: () => unsimulated("installations", "submit"),
    invite: () => unsimulated("installations", "invite"),
    list: () => Effect.map(world, installationsFixtures.installations.list),
    change: () => unsimulated("installations", "change"),
    audit: () => unsimulated("installations", "audit"),
    simulate: () => unsimulated("installations", "simulate")
  }))
