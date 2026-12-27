/**
 * Home's setup transitions. An installed app joins the desktop.
 * @stability unstable
 * @since 0.0.1
 */
import { makeSetupActions } from "@envoyos/react-host/setup/preview/Actions"

import { withInstalledApp } from "../world/setup.ts"
import type { World } from "../world/World.ts"

/**
 * Every setup action, by name.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const setup = makeSetupActions<World>({ installed: withInstalledApp })
