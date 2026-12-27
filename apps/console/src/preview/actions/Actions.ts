/**
 * Every Console preview action, for the store's registry and the replay test.
 * @stability unstable
 * @since 0.0.1
 */
import type * as Store from "@envoyos/preview/Store"

import type { World } from "../world/World.ts"
import { accessActions } from "./access.ts"
import { activityActions } from "./activity.ts"
import { connectionsActions } from "./connections.ts"
import { dataActions } from "./data.ts"
import { executionActions } from "./execution.ts"
import { intelligenceActions } from "./intelligence.ts"
import { observabilityActions } from "./observability.ts"
import { platformActions } from "./platform.ts"
import { settingsActions } from "./settings.ts"
import { setupActions } from "./setup.ts"

/**
 * Every action, by domain.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const actions: ReadonlyArray<Store.AnyAction<World>> = [
  ...platformActions,
  ...settingsActions,
  ...setupActions,
  ...executionActions,
  ...activityActions,
  ...accessActions,
  ...dataActions,
  ...observabilityActions,
  ...intelligenceActions,
  ...connectionsActions
]
