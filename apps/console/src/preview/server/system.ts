/**
 * The `system` group: release status and application discovery. Reads answer from the world through `systemFixtures`, so the encode
 * test checks what is served. An endpoint the world does not cover yet dies with `unsimulated`; the route test
 * reports it. Endpoints are grouped by the domain that simulates them.
 * @stability unstable
 * @since 0.0.1
 */
import type { system } from "@envoyos/api/Api"
import { EnvoyosApi } from "@envoyos/client/Atoms"
import * as Store from "@envoyos/preview/Store"
import type * as Testing from "@envoyos/preview/Testing"
import { Missing } from "@envoyos/sdk/Errors"
import { Effect } from "effect"
import { HttpApiBuilder } from "effect/http-api"

import type { World } from "../world/World.ts"

const world = Store.read<World>()

/**
 * What each simulated read of `system` serves, built from the world.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export const systemFixtures = {
  system: {
    // Domain A: platform, settings and overview
    status: (world) => world.platform.release,
    applications: (world) => world.platform.applications
  }
} satisfies Testing.Fixtures<typeof system, World>

/**
 * The `system` handlers.
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const systemGroup = HttpApiBuilder.group(EnvoyosApi, "system", (handlers) =>
  handlers.handleAll({
    // Domain A: platform, settings and overview
    status: () => Effect.map(world, systemFixtures.system.status),
    applications: () => Effect.map(world, systemFixtures.system.applications),
    application: Effect.fnUntraced(function*({ params }) {
      const application = (yield* world).platform.applications.find((candidate) => candidate.id === params.id)
      if (!application) return yield* new Missing({})

      return application
    })
  }))
