/**
 * The observability domain's actions: pure transitions over the world, named `observability.<verb>`. Write handlers and the panel use
 * the same ones, so both replay after a reload. Add each to `actions` below.
 * @stability unstable
 * @since 0.0.1
 */
import type * as Store from "@envoyos/preview/Store"

import type { World } from "../world/World.ts"

/**
 * Every observability action.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const observabilityActions: ReadonlyArray<Store.AnyAction<World>> = []
