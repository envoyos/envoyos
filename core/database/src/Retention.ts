/**
 * The contract every retention target implements. Each owning package exports its prune functions with this shape,
 * and the server's retention runner calls them in batches.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { Effect } from "effect"

import type { Database } from "./Database.ts"

/**
 * Deletes at most `limit` rows whose clock is older than `before` (Unix milliseconds) and returns how many it deleted.
 * A prune runs one short transaction, takes its rows with `FOR UPDATE SKIP LOCKED`, lets cascades remove children and
 * never calls a provider.
 *
 * @category models
 * @stability unstable
 * @since 0.0.1
 */
export type Prune<E = never> = (before: number, limit: number) => Effect.Effect<number, E, Database>
