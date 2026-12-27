/**
 * The setup group, served from the world with the handlers Console's preview shares.
 * @stability unstable
 * @since 0.0.1
 */
import { setupHandlers } from "@envoyos/react-host/setup/preview/Handlers"
import { HttpApiBuilder } from "effect/http-api"

import { setup } from "../actions/setup.ts"
import { HomeApi } from "../api.ts"
import { setupApps, setupState } from "../world/setup.ts"

/**
 * The setup handlers.
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const setupRoutes = HttpApiBuilder.group(
  HomeApi,
  "setup",
  (handlers) => handlers.handleAll(setupHandlers(setup, { state: setupState, apps: setupApps }))
)
