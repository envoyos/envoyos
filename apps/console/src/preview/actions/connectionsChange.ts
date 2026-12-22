/**
 * How the connections actions change their slice: one update over the slice, stable ids for new records and
 * replacing one record by id.
 * @stability unstable
 * @since 0.0.1
 */
import type * as Store from "@envoyos/preview/Store"
import type { Result, Schema } from "effect"

import type { ConnectionsSlice } from "../world/connections.ts"
import type { World } from "../world/World.ts"

/**
 * A JSON object action argument.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type JsonObject = { readonly [key: string]: Schema.Json }

/**
 * What a connections action answers: the change, or its declared error.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Outcome<E> = Result.Result<Store.Change<World>, E>

/**
 * The world with the connections slice changed by `change`.
 * @stability unstable
 * @category combinators
 * @since 0.0.1
 */
export const update = (world: World, change: (slice: ConnectionsSlice) => Partial<ConnectionsSlice>): World => ({
  ...world,
  connections: { ...world.connections, ...change(world.connections) }
})

/**
 * The next free index for a record an action creates. Indexes sit above the generated ones so they never collide.
 * Every action that creates a record bumps `sequence`.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const next = (world: World) => 10_000 + world.connections.sequence

/**
 * `items` with the record `id` changed by `change`.
 * @stability unstable
 * @category combinators
 * @since 0.0.1
 */
export const replace = <A extends { readonly id: string }>(
  items: ReadonlyArray<A>,
  id: string,
  change: (item: A) => A
) => items.map((item) => item.id === id ? change(item) : item)
