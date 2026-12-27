/**
 * The `setup` group, served from the world with the handlers Home's preview shares.
 * @stability unstable
 * @since 0.0.1
 */
import { setupHandlers } from "@envoyos/react-host/setup/preview/Handlers"
import { HttpApiBuilder } from "effect/http-api"

import { setup } from "../actions/setup.ts"
import { ConsoleApi } from "../api.ts"
import { setupApps, setupState } from "../world/setup.ts"
import type { World } from "../world/World.ts"

/**
 * What each setup read serves.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export const setupFixtures = {
  setup: { state: setupState, apps: setupApps, telegram: (world: World) => world.setup.state.telegram }
}

/**
 * The `setup` handlers.
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const setupGroup = HttpApiBuilder.group(
  ConsoleApi,
  "setup",
  (handlers) => handlers.handleAll(setupHandlers(setup, { state: setupState, apps: setupApps }))
)
