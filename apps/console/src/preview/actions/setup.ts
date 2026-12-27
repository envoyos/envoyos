/**
 * The setup's actions over Console's world. A save changes the host's providers too, and an installed app joins the
 * platform the way the host adds it.
 * @stability unstable
 * @since 0.0.1
 */
import { makeSetupActions } from "@envoyos/react-host/setup/preview/Actions"
import { Result } from "effect"

import { syncHost } from "../world/setup.ts"
import type { World } from "../world/World.ts"
import { install } from "./installations.ts"

/**
 * Every setup action, by name.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const setup = makeSetupActions<World>({
  synced: syncHost,
  // The host refuses an app that is gone or already installed, and the world then stays as it is.
  installed: (world, slug) =>
    Result.match(install(world, slug), { onFailure: () => world, onSuccess: (change) => change.world })
})

/**
 * The setup actions, for the store's registry.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const setupActions = Object.values(setup)
