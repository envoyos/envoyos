/**
 * The activity domain's actions: pure transitions over the world, named `activity.<verb>`. Write handlers and the panel use
 * the same ones, so both replay after a reload. Add each to `actions` below.
 * @stability unstable
 * @since 0.0.1
 */
import type * as Store from "@envoyos/preview/Store"

import type { World } from "../world/World.ts"

/**
 * Every activity action.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const activityActions: ReadonlyArray<Store.AnyAction<World>> = []
