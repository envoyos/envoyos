/**
 * The `schedules` group: schedules and their runs. Reads answer from the world through `schedulesFixtures`, so the encode
 * test checks what is served. An endpoint the world does not cover yet dies with `unsimulated`; the route test
 * reports it. Endpoints are grouped by the domain that simulates them.
 * @stability unstable
 * @since 0.0.1
 */
import type { schedules } from "@envoyos/api/Schedules"
import { EnvoyosApi } from "@envoyos/client/Atoms"
import type * as Testing from "@envoyos/preview/Testing"
import { unsimulated } from "@envoyos/preview/Transport"
import { HttpApiBuilder } from "effect/http-api"

import type { World } from "../world/World.ts"

/**
 * What each simulated read of `schedules` serves, built from the world.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export const schedulesFixtures = {
  schedules: {}
} satisfies Testing.Fixtures<typeof schedules, World>

/**
 * The `schedules` handlers.
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const schedulesGroup = HttpApiBuilder.group(EnvoyosApi, "schedules", (handlers) =>
  handlers.handleAll({
    // Domain B: execution, activity, access and data
    list: () => unsimulated("schedules", "list"),
    history: () => unsimulated("schedules", "history"),
    preview: () => unsimulated("schedules", "preview"),
    create: () => unsimulated("schedules", "create"),
    update: () => unsimulated("schedules", "update"),
    pause: () => unsimulated("schedules", "pause"),
    resume: () => unsimulated("schedules", "resume"),
    remove: () => unsimulated("schedules", "remove"),
    trigger: () => unsimulated("schedules", "trigger")
  }))
