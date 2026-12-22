/**
 * The `recovery` group: recovery status and suspended credentials. Reads answer from the world through `recoveryFixtures`, so the encode
 * test checks what is served. An endpoint the world does not cover yet dies with `unsimulated`; the route test
 * reports it. Endpoints are grouped by the domain that simulates them.
 * @stability unstable
 * @since 0.0.1
 */
import type { recovery } from "@envoyos/api/Recovery"
import { EnvoyosApi } from "@envoyos/client/Atoms"
import * as Store from "@envoyos/preview/Store"
import type * as Testing from "@envoyos/preview/Testing"
import { Effect } from "effect"
import { HttpApiBuilder } from "effect/http-api"

import { resumeCredentials } from "../actions/data.ts"
import type { World } from "../world/World.ts"

const world = Store.read<World>()

/**
 * What each simulated read of `recovery` serves, built from the world.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export const recoveryFixtures = {
  recovery: {
    // Domain B: execution, activity, access and data
    status: (world) => world.data.recovery,
    suspended: (world) => world.data.suspended
  }
} satisfies Testing.Fixtures<typeof recovery, World>

/**
 * The `recovery` handlers.
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const recoveryGroup = HttpApiBuilder.group(EnvoyosApi, "recovery", (handlers) =>
  handlers.handleAll({
    // Domain B: execution, activity, access and data
    status: () => Effect.map(world, recoveryFixtures.recovery.status),
    suspended: () => Effect.map(world, recoveryFixtures.recovery.suspended),
    resume: Effect.fnUntraced(function*({ payload }) {
      yield* Store.act(resumeCredentials, payload.service, payload.count)

      return { service: payload.service, resumed: payload.count }
    })
  }))
